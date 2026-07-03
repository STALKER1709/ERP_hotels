import { Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_SECONDS } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { PasswordService } from "../security/password.service";
import { HmacService } from "../security/hmac.service";
import { AuditService } from "../audit/audit.service";
import type { EnvConfig } from "../config/env.validation";

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    roleName: string;
    organizationId: string;
    hotelId: string | null;
  };
}

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  private readonly refreshSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly passwordService: PasswordService,
    private readonly hmacService: HmacService,
    private readonly auditService: AuditService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.refreshSecret = configService.get("JWT_REFRESH_SECRET", { infer: true });
  }

  async login(email: string, password: string, meta: RequestMeta): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { role: true },
    });

    // Message generique volontaire : ne jamais reveler si l'email existe.
    const invalidCredentials = () =>
      new UnauthorizedException("Identifiants invalides");

    if (!user || !user.isActive) {
      throw invalidCredentials();
    }

    const passwordValid = await this.passwordService.verify(password, user.passwordHash);
    if (!passwordValid) {
      await this.auditService.log({
        action: "auth.login.failed",
        entityType: "User",
        entityId: user.id,
        organizationId: user.organizationId,
        hotelId: user.hotelId ?? undefined,
        ipAddress: meta.ipAddress,
      });
      throw invalidCredentials();
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const accessToken = this.signAccessToken(user.id);
    const refreshToken = await this.issueRefreshToken(user.id, meta);

    await this.auditService.log({
      action: "auth.login.success",
      entityType: "User",
      entityId: user.id,
      organizationId: user.organizationId,
      hotelId: user.hotelId ?? undefined,
      userId: user.id,
      ipAddress: meta.ipAddress,
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        roleName: user.role.name,
        organizationId: user.organizationId,
        hotelId: user.hotelId,
      },
    };
  }

  async refresh(refreshToken: string, meta: RequestMeta): Promise<LoginResult> {
    const tokenHash = this.hmacService.hash(this.refreshSecret, refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { include: { role: true } } },
    });

    const invalidToken = () => new UnauthorizedException("Session expiree, veuillez vous reconnecter");

    if (!existing) {
      throw invalidToken();
    }

    if (existing.revokedAt) {
      // Reutilisation d'un refresh token deja revoque : signe probable de vol.
      // Revocation defensive de toutes les sessions de l'utilisateur.
      await this.prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.auditService.log({
        action: "auth.refresh.reuse_detected",
        entityType: "User",
        entityId: existing.userId,
        userId: existing.userId,
        ipAddress: meta.ipAddress,
      });
      throw invalidToken();
    }

    if (existing.expiresAt < new Date()) {
      throw invalidToken();
    }

    if (!existing.user.isActive) {
      throw invalidToken();
    }

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    const accessToken = this.signAccessToken(existing.user.id);
    const newRefreshToken = await this.issueRefreshToken(existing.user.id, meta);

    return {
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user: {
        id: existing.user.id,
        email: existing.user.email,
        firstName: existing.user.firstName,
        lastName: existing.user.lastName,
        roleName: existing.user.role.name,
        organizationId: existing.user.organizationId,
        hotelId: existing.user.hotelId,
      },
    };
  }

  async logout(refreshToken: string): Promise<void> {
    const tokenHash = this.hmacService.hash(this.refreshSecret, refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private signAccessToken(userId: string): string {
    return this.jwtService.sign(
      { sub: userId },
      { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    );
  }

  private async issueRefreshToken(userId: string, meta: RequestMeta): Promise<string> {
    const plainToken = this.hmacService.generateOpaqueToken();
    const tokenHash = this.hmacService.hash(this.refreshSecret, plainToken);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
      },
    });

    return plainToken;
  }
}
