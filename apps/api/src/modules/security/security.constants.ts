import { Permission, rolePermissionMatrix, UserRole } from "@the-office-on-rent/shared";

export const initialRoles = Object.values(UserRole).map((role) => ({
  name: role,
  permissions: rolePermissionMatrix[role],
  system: true,
}));

export const initialPermissions = Object.values(Permission).map((permission) => ({
  key: permission,
  description: permission.replace(":", " "),
  system: true,
}));
