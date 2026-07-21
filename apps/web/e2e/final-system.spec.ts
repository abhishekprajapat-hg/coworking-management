import { expect, test, type Page } from "@playwright/test";

function token() {
  const payload = Buffer.from(
    JSON.stringify({
      permissions: [
        "inventory:read",
        "inventory:write",
        "tenants:read",
        "tenants:write",
        "kyc:read",
        "kyc:write",
        "kyc:review",
        "quotations:read",
        "quotations:write",
        "reservations:read",
        "reservations:write",
        "allocations:read",
        "allocations:write",
        "agreements:read",
        "agreements:write",
        "agreements:activate",
        "billing:read",
        "billing:write",
        "operations:read",
        "operations:write",
        "reception:read",
        "reception:write",
        "reports:read",
        "audit:read",
        "notifications:read",
      ],
    }),
  ).toString("base64");
  return `header.${payload}.signature`;
}

async function mockFinalSystem(page: Page) {
  await page.addInitScript(
    ({ accessToken }) => {
      window.localStorage.setItem("tor_access_token", accessToken);
      window.localStorage.setItem(
        "tor_user",
        JSON.stringify({
          id: "64f000000000000000000901",
          email: "admin@example.com",
          name: "Admin User",
          status: "ACTIVE",
        }),
      );
    },
    { accessToken: token() },
  );

  await page.route("**/health", async (route) => {
    await route.fulfill({ json: { data: { status: "ok" }, error: null } });
  });
  await page.route("**/api/**", async (route) => {
    await route.fulfill({ json: { data: { ok: true }, error: null } });
  });
  await page.route("**/api/inventory/locations**", async (route) => {
    await route.fulfill({
      json: {
        data: {
          items: [
            {
              id: "64f000000000000000000001",
              name: "Jaipur Central",
              code: "JAI",
              address: { city: "Jaipur", state: "Rajasthan", postalCode: "302001" },
              status: "ACTIVE",
            },
          ],
          total: 1,
          page: 1,
          limit: 20,
        },
        error: null,
      },
    });
  });
  await page.route("**/api/inventory/floors**", async (route) => {
    await route.fulfill({
      json: {
        data: {
          items: [
            {
              id: "64f000000000000000000002",
              name: "First Floor",
              code: "F1",
              level: 1,
              status: "ACTIVE",
            },
          ],
          total: 1,
        },
        error: null,
      },
    });
  });
  await page.route("**/api/inventory/cabins/64f**", async (route) => {
    await route.fulfill({
      json: {
        data: {
          id: "64f000000000000000000003",
          name: "Cabin 1",
          cabinNumber: "C-1",
          capacity: 4,
          status: "ACTIVE",
          fullCabinMonthlyPricePaise: 200000,
          seats: [],
        },
        error: null,
      },
    });
  });
  await page.route("**/api/inventory/cabins**", async (route) => {
    await route.fulfill({
      json: {
        data: {
          items: [
            {
              id: "64f000000000000000000003",
              name: "Cabin 1",
              cabinNumber: "C-1",
              capacity: 4,
              status: "ACTIVE",
              perSeatMonthlyPricePaise: 100000,
            },
          ],
          total: 1,
        },
        error: null,
      },
    });
  });
  await page.route("**/api/tenants?**", async (route) => {
    await route.fulfill({
      json: {
        data: {
          items: [{ id: "64f000000000000000000101", displayName: "Acme India", status: "ACTIVE" }],
          total: 1,
        },
        error: null,
      },
    });
  });
  await page.route("**/api/tenants/64f000000000000000000101/kyc", async (route) => {
    await route.fulfill({
      json: {
        data: {
          submission: { id: "ks1", state: "UNDER_REVIEW", progressPercent: 60 },
          requirements: [{ id: "pan", label: "Company PAN", code: "COMPANY_PAN", required: true }],
          documents: [
            {
              id: "doc1",
              requirementId: "pan",
              displayName: "Company PAN",
              status: "SUBMITTED",
              versions: [
                {
                  id: "docv1",
                  versionNumber: 1,
                  originalFileName: "pan.pdf",
                  createdAt: "2026-08-01T00:00:00.000Z",
                },
              ],
            },
          ],
          notifications: [
            {
              id: "n1",
              title: "KYC submitted",
              message: "Review is in progress.",
              createdAt: "2026-08-01T00:00:00.000Z",
            },
          ],
        },
        error: null,
      },
    });
  });
  await page.route("**/api/tenants/64f000000000000000000101", async (route) => {
    await route.fulfill({
      json: {
        data: { id: "64f000000000000000000101", displayName: "Acme India", members: [] },
        error: null,
      },
    });
  });
  await page.route("**/api/kyc/review-queue", async (route) => {
    await route.fulfill({
      json: {
        data: [{ tenantCompanyId: "64f000000000000000000101", state: "UNDER_REVIEW" }],
        error: null,
      },
    });
  });
  await page.route("**/api/kyc/requirements", async (route) => {
    await route.fulfill({ json: { data: [{ id: "pan", label: "Company PAN" }], error: null } });
  });
  await page.route("**/api/commercial/availability**", async (route) => {
    await route.fulfill({
      json: {
        data: [
          {
            cabinId: "64f000000000000000000003",
            cabinNumber: "C-1",
            cabinName: "Cabin 1",
            capacity: 4,
            availableSeatIds: ["s1", "s2"],
            availableSeatLabels: ["A", "B"],
            fullCabinMonthlyPricePaise: 200000,
            perSeatMonthlyPricePaise: 100000,
          },
        ],
        error: null,
      },
    });
  });
  await page.route("**/api/commercial/quotations", async (route) => {
    await route.fulfill({
      json: { data: [{ id: "q1", state: "DRAFT", totalPaise: 200000 }], error: null },
    });
  });
  await page.route("**/api/commercial/reservations", async (route) => {
    await route.fulfill({ json: { data: [{ id: "r1", state: "ACTIVE" }], error: null } });
  });
  await page.route("**/api/commercial/allocations", async (route) => {
    await route.fulfill({ json: { data: [{ id: "a1", state: "ACTIVE" }], error: null } });
  });
  await page.route("**/api/agreements**", async (route) => {
    await route.fulfill({
      json: { data: [{ id: "ag1", state: "ACTIVE", signatureStatus: "SIGNED" }], error: null },
    });
  });
  await page.route("**/api/billing/invoices**", async (route) => {
    await route.fulfill({
      json: {
        data: [
          {
            id: "inv1",
            invoiceNumber: "INV-1",
            state: "ISSUED",
            totalPaise: 118000,
            amountDuePaise: 100000,
            dueDate: "2026-08-01T00:00:00.000Z",
          },
        ],
        error: null,
      },
    });
  });
  await page.route("**/api/operations/**", async (route) => {
    const url = route.request().url();
    if (route.request().method() !== "GET") {
      await route.fulfill({ json: { data: { ok: true }, error: null } });
      return;
    }
    if (url.includes("tickets")) {
      await route.fulfill({
        json: {
          data: [
            {
              id: "t1",
              title: "AC issue",
              category: "Maintenance",
              priority: "HIGH",
              status: "OPEN",
            },
          ],
          error: null,
        },
      });
      return;
    }
    if (url.includes("visitors")) {
      await route.fulfill({
        json: {
          data: [
            {
              id: "v1",
              visitorName: "Guest",
              hostEmployeeName: "Host",
              visitStartAt: "2026-08-01T10:00:00.000Z",
              approvalStatus: "PENDING",
            },
          ],
          error: null,
        },
      });
      return;
    }
    if (url.includes("meeting-rooms")) {
      await route.fulfill({
        json: {
          data: [{ id: "m1", name: "Board Room", capacity: 8, hourlyPricePaise: 150000 }],
          error: null,
        },
      });
      return;
    }
    if (url.includes("meeting-bookings")) {
      await route.fulfill({
        json: {
          data: [
            {
              id: "b1",
              title: "Planning",
              startAt: "2026-08-01T10:00:00.000Z",
              endAt: "2026-08-01T11:00:00.000Z",
              status: "APPROVED",
              chargePaise: 150000,
            },
          ],
          error: null,
        },
      });
      return;
    }
    await route.fulfill({
      json: {
        data: [
          {
            id: "an1",
            title: "Notice",
            body: "Welcome",
            audience: "OPERATOR_WIDE",
            visibleFrom: "2026-08-01T00:00:00.000Z",
          },
        ],
        error: null,
      },
    });
  });
  await page.route("**/api/reports**", async (route) => {
    await route.fulfill({
      json: {
        data: {
          report: "location-occupancy",
          rows: [{ name: "Jaipur Central", occupancyPercent: 50 }],
          page: 1,
          limit: 25,
          total: 1,
        },
        error: null,
      },
    });
  });
  await page.route("**/api/audit-events**", async (route) => {
    await route.fulfill({
      json: {
        data: {
          rows: [
            { action: "auth.login", requestId: "req-1", createdAt: "2026-08-01T00:00:00.000Z" },
          ],
          page: 1,
          limit: 25,
          total: 1,
        },
        error: null,
      },
    });
  });
}

test("final system primary journeys render across admin, tenant and reception surfaces", async ({
  page,
}) => {
  await mockFinalSystem(page);

  await page.goto("/locations");
  await expect(page.getByText("Jaipur Central")).toBeVisible();

  await page.goto("/tenants");
  await expect(page.getByText("Acme India")).toBeVisible();

  await page.goto("/kyc");
  await page.getByLabel("Tenant company ID").fill("64f000000000000000000101");
  await expect(page.getByText(/KYC status/i)).toBeVisible();

  await page.goto("/commercial");
  await expect(page.getByRole("heading", { name: /Quotations and allocation/i })).toBeVisible();

  await page.goto("/agreements");
  await expect(page.getByRole("heading", { name: "Agreements", exact: true })).toBeVisible();

  await page.goto("/billing");
  await expect(page.getByText("INV-1")).toBeVisible();

  await page.goto("/operations");
  await expect(page.getByText("AC issue")).toBeVisible();
  await page.getByRole("button", { name: "New ticket" }).click();
  await expect(page.getByText("Ticket created.")).toBeVisible();

  await page.goto("/reception");
  await expect(page.getByText("Guest")).toBeVisible();
  await page.getByRole("button", { name: "Visitor request" }).click();
  await expect(page.getByText("Visitor request created.")).toBeVisible();

  await page.goto("/tenant/operations");
  await expect(page.getByRole("heading", { name: "Tenant Operations" })).toBeVisible();

  await page.goto("/reports");
  await expect(page.getByRole("heading", { name: "Reports and Audit" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Jaipur Central" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "auth.login" })).toBeVisible();
});
