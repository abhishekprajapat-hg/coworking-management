import { describe, expect, it } from "vitest";
import { fail, ok, Permission, rolePermissionMatrix, UserRole } from "../src/index.js";

describe("api response helpers", () => {
  it("creates a success envelope", () => {
    expect(ok({ healthy: true })).toEqual({
      data: { healthy: true },
      error: null,
    });
  });

  it("creates an error envelope", () => {
    expect(fail("BAD_REQUEST", "Invalid request")).toEqual({
      data: null,
      error: {
        code: "BAD_REQUEST",
        message: "Invalid request",
      },
    });
  });

  it("keeps permissions configurable through the shared role matrix", () => {
    expect(rolePermissionMatrix[UserRole.OperatorAdmin]).toContain(Permission.UsersWrite);
    expect(rolePermissionMatrix[UserRole.TenantMember]).toEqual(
      expect.arrayContaining([
        Permission.TenantPortalRead,
        Permission.TenantsRead,
        Permission.KycRead,
        Permission.KycWrite,
        Permission.DocumentsRead,
        Permission.DocumentsWrite,
      ]),
    );
  });
});
