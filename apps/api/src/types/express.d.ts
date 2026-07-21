import type { Permission, UserRole } from "@the-office-on-rent/shared";

declare global {
  namespace Express {
    interface Request {
      id?: string;
      auth?: {
        userId: string;
        email: string;
        sessionId: string;
        roles: UserRole[];
        permissions: Permission[];
        operatorId?: string;
        locationIds: string[];
        tenantId?: string;
        isPlatformAdmin: boolean;
      };
      scope?: {
        operatorId?: string;
        locationIds: string[];
        tenantId?: string;
      };
    }
  }
}

export {};
