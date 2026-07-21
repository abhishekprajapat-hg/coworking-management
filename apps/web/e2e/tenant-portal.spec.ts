import { expect, test, type Page } from "@playwright/test";

const dashboard = {
  company: {
    id: "64f000000000000000000101",
    displayName: "Acme India",
    legalName: "Acme India Private Limited",
    email: "hello@acme.example",
    phone: "+919999999993",
    status: "ACTIVE",
    panMasked: "AB******4F",
    gstinMasked: "08***********Z5",
  },
  location: { name: "Jaipur Central", address: { city: "Jaipur", state: "Rajasthan" } },
  space: {
    agreement: {
      id: "64f000000000000000000201",
      state: "ACTIVE",
      endDate: "2027-01-01T00:00:00.000Z",
    },
    allocation: { id: "64f000000000000000000301" },
    resourceSnapshot: {
      cabinNumber: "C-901",
      cabinName: "Tenant Cabin",
      seatIds: ["64f000000000000000000401", "64f000000000000000000402"],
      seatLabels: ["A", "B"],
    },
    currentRentPaise: 200000,
    agreementExpiry: "2027-01-01T00:00:00.000Z",
  },
  members: [
    {
      id: "64f000000000000000000501",
      fullName: "Tenant Member One",
      email: "member.one@acme.example",
      phone: "+919999999904",
      accessStatus: "ACTIVE",
    },
  ],
  seatAssignments: [],
  billing: {
    outstandingBalancePaise: 186000,
    nextDueDate: "2026-01-08T00:00:00.000Z",
    latestInvoice: {
      id: "64f000000000000000000601",
      invoiceNumber: "INV-00001",
      state: "ISSUED",
      totalPaise: 236000,
      amountDuePaise: 186000,
      dueDate: "2026-01-08T00:00:00.000Z",
    },
    recentPayments: [
      {
        id: "64f000000000000000000701",
        paymentNumber: "PAY-00001",
        amountPaise: 50000,
        allocatedPaise: 50000,
        receivedAt: "2026-01-03T00:00:00.000Z",
      },
    ],
  },
  securityDeposit: {
    balancePaise: 400000,
    transactions: [
      {
        id: "64f000000000000000000801",
        type: "RECEIVED",
        amountPaise: 400000,
        transactionDate: "2026-01-01T00:00:00.000Z",
      },
    ],
  },
  kyc: { state: "APPROVED", progressPercent: 100, documentsUploaded: 4 },
  supportSummary: { openRequests: 1, latestRequests: [] },
  announcements: [],
};

function token(canWrite: boolean) {
  const payload = Buffer.from(
    JSON.stringify({
      permissions: canWrite
        ? ["tenant-portal:read", "tenant-portal:write"]
        : ["tenant-portal:read"],
    }),
  ).toString("base64");
  return `header.${payload}.signature`;
}

async function mockTenantPortal(page: Page, canWrite: boolean) {
  await page.addInitScript(
    ({ accessToken }) => {
      window.localStorage.setItem("tor_access_token", accessToken);
      window.localStorage.setItem(
        "tor_user",
        JSON.stringify({
          id: "64f000000000000000000901",
          email: "tenant@example.com",
          name: "Tenant User",
          status: "ACTIVE",
        }),
      );
    },
    { accessToken: token(canWrite) },
  );
  await page.route("**/api/tenant-portal/members", async (route) => {
    await route.fulfill({ json: { data: { ok: true }, error: null } });
  });
  await page.route("**/api/tenant-portal/seat-assignments", async (route) => {
    await route.fulfill({ json: { data: { ok: true }, error: null } });
  });
  await page.route("**/api/tenant-portal/payment-references", async (route) => {
    await route.fulfill({ json: { data: { ok: true }, error: null } });
  });
  await page.route("**/api/tenant-portal/dashboard", async (route) => {
    await route.fulfill({ json: { data: dashboard, error: null } });
  });
  await page.route("**/api/billing/invoices", async (route) => {
    await route.fulfill({ json: { data: [dashboard.billing.latestInvoice], error: null } });
  });
  await page.route("**/api/tenant-portal/notification-preferences", async (route) => {
    await route.fulfill({
      json: {
        data: {
          emailInvoices: true,
          emailPayments: true,
          emailKyc: true,
          emailAnnouncements: false,
        },
        error: null,
      },
    });
  });
}

test("tenant admin sees dashboard and can start primary actions", async ({ page }) => {
  await mockTenantPortal(page, true);
  await page.goto("/tenant");
  await expect(page.getByRole("heading", { name: "Tenant Portal" })).toBeVisible();
  await expect(page.getByText("Acme India", { exact: true })).toBeVisible();
  await expect(page.getByText("Cabin C-901")).toBeVisible();
  await expect(page.getByText("INV-00001")).toBeVisible();

  await page.getByRole("link", { name: /Members/ }).click();
  await page.getByPlaceholder("Full name").fill("New Member");
  await page.getByRole("button", { name: "Add member" }).click();
  await expect(page.getByRole("button", { name: "Assign first seat" })).toBeVisible();

  await page.getByRole("link", { name: /Payments/ }).click();
  await page.getByPlaceholder("Payment reference").fill("UTR12345");
  await page.getByRole("button", { name: "Submit reference" }).click();
});

test("tenant member gets read-only portal controls", async ({ page }) => {
  await mockTenantPortal(page, false);
  await page.goto("/tenant/members");
  await expect(page.getByText("Tenant Member One")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add member" })).toHaveCount(0);
  await page.goto("/tenant/payments");
  await expect(page.getByRole("button", { name: "Submit reference" })).toHaveCount(0);
});
