import { SetMetadata } from "@nestjs/common";
import type { Permission } from "@erp-hotels/shared";

export const PERMISSIONS_KEY = "permissions";

/** Declare les permissions requises pour acceder a une route (RBAC). */
export const RequirePermissions = (
  ...permissions: Permission[]
): MethodDecorator & ClassDecorator => SetMetadata(PERMISSIONS_KEY, permissions);
