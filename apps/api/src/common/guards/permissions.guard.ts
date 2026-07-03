import { ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { CanActivate } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Permission } from "@erp-hotels/shared";
import type { Request } from "express";
import { PERMISSIONS_KEY } from "../decorators/permissions.decorator";
import type { AuthenticatedUser } from "../../auth/auth.types";

/**
 * Verifie que l'utilisateur authentifie possede toutes les permissions
 * requises par la route. Fail-closed : sans permission declaree requise,
 * l'acces est autorise (route ouverte a tout utilisateur authentifie) ;
 * mais des qu'une permission est requise et absente, l'acces est refuse.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<Permission[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { user: AuthenticatedUser }>();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException("Acces refuse");
    }

    const hasAllPermissions = requiredPermissions.every((permission) =>
      user.permissions.includes(permission),
    );

    if (!hasAllPermissions) {
      throw new ForbiddenException("Permissions insuffisantes");
    }

    return true;
  }
}
