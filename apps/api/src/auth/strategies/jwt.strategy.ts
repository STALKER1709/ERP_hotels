import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ConfigService } from "@nestjs/config";
import { ExtractJwt, Strategy } from "passport-jwt";
import { DEFAULT_ROLE_PERMISSIONS } from "@erp-hotels/shared";
import type { Permission } from "@erp-hotels/shared";
import { PrismaService } from "../../prisma/prisma.service";
import type { EnvConfig } from "../../config/env.validation";
import type { AuthenticatedUser } from "../auth.types";

interface AccessTokenPayload {
  sub: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService<EnvConfig, true>,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get("JWT_ACCESS_SECRET", { infer: true }),
    });
  }

  /**
   * Le payload JWT ne porte que l'identifiant utilisateur : les permissions
   * et le statut sont relus en base a chaque requete pour qu'un changement
   * de role, une desactivation ou une suspension de licence prennent effet
   * immediatement, sans attendre l'expiration du token.
   */
  async validate(payload: AccessTokenPayload): Promise<AuthenticatedUser> {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException("Session invalide");
    }

    const permissions = (
      user.role.permissions.length > 0
        ? user.role.permissions
        : DEFAULT_ROLE_PERMISSIONS[user.role.name as keyof typeof DEFAULT_ROLE_PERMISSIONS] ?? []
    ) as Permission[];

    return {
      userId: user.id,
      organizationId: user.organizationId,
      hotelId: user.hotelId,
      email: user.email,
      roleName: user.role.name,
      permissions,
    };
  }
}
