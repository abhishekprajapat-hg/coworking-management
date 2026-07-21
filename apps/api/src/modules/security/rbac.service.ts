import { tenantRoles, type Permission, type UserRole } from "@the-office-on-rent/shared";
import { initialPermissions, initialRoles } from "./security.constants.js";
import { PermissionModel, RoleModel } from "./security.models.js";

export async function syncSystemRbac(): Promise<void> {
  await PermissionModel.bulkWrite(
    initialPermissions.map((permission) => ({
      updateOne: {
        filter: { key: permission.key },
        update: { $set: permission },
        upsert: true,
      },
    })),
  );
  await RoleModel.bulkWrite(
    initialRoles.map((role) => ({
      updateOne: {
        filter: { name: role.name },
        update: { $set: role },
        upsert: true,
      },
    })),
  );
}

export async function resolvePermissions(roleNames: UserRole[]): Promise<Permission[]> {
  const roles = await RoleModel.find({ name: { $in: roleNames } }).lean();
  const permissions = new Set<Permission>();

  for (const role of roles) {
    for (const permission of role.permissions) {
      permissions.add(permission);
    }
  }

  return [...permissions];
}

export function hasPermission(permissions: Permission[], permission: Permission): boolean {
  return permissions.includes(permission);
}

export function isTenantRole(roleNames: UserRole[]): boolean {
  return roleNames.some((role) => tenantRoles.includes(role));
}
