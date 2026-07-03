import type { Permission } from "@erp-hotels/shared";

/** Forme du payload JWT et de request.user apres authentification. */
export interface AuthenticatedUser {
  userId: string;
  organizationId: string;
  hotelId: string | null;
  email: string;
  roleName: string;
  permissions: Permission[];
}
