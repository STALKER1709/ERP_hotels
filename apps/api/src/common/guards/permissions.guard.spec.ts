import { ForbiddenException } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { Permission } from "@erp-hotels/shared";
import { PermissionsGuard } from "./permissions.guard";
import type { AuthenticatedUser } from "../../auth/auth.types";

function buildContext(user: AuthenticatedUser | undefined): ExecutionContext {
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  } as unknown as ExecutionContext;
}

function buildUser(permissions: Permission[]): AuthenticatedUser {
  return {
    userId: "user-1",
    organizationId: "org-1",
    hotelId: "hotel-1",
    email: "user@example.com",
    roleName: "RECEPTION",
    permissions,
  };
}

describe("PermissionsGuard", () => {
  it("allows access when no permission is required on the route", () => {
    const reflector = { getAllAndOverride: () => undefined } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(guard.canActivate(buildContext(buildUser([])))).toBe(true);
  });

  it("allows access when the user has all required permissions", () => {
    const reflector = {
      getAllAndOverride: () => [Permission.RESERVATION_CREATE],
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const user = buildUser([Permission.RESERVATION_CREATE, Permission.RESERVATION_READ]);
    expect(guard.canActivate(buildContext(user))).toBe(true);
  });

  it("denies access when a required permission is missing", () => {
    const reflector = {
      getAllAndOverride: () => [Permission.LICENSE_MANAGE],
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const user = buildUser([Permission.RESERVATION_CREATE]);
    expect(() => guard.canActivate(buildContext(user))).toThrow(ForbiddenException);
  });

  it("denies access when there is no authenticated user but permissions are required", () => {
    const reflector = {
      getAllAndOverride: () => [Permission.RESERVATION_CREATE],
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    expect(() => guard.canActivate(buildContext(undefined))).toThrow(ForbiddenException);
  });
});
