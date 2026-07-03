import { ForbiddenException, Injectable, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  ACCOUNT_LOCKOUT_DURATION_MINUTES,
  MAX_FAILED_LOGIN_ATTEMPTS,
  PASSWORD_RESET_TOKEN_TTL_MINUTES,
  REFRESH_TOKEN_TTL_SECONDS,
} from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { PasswordService } from "../security/password.service";
import { HmacService } from "../security/hmac.service";
import { AuditService } from "../audit/audit.service";
import { NotificationService } from "../notifications/notification.service";
import { NotificationChannel } from "../notifications/notification.types";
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
    private readonly notificationService: NotificationService,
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

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.auditService.log({
        action: "auth.login.blocked_locked_account",
        entityType: "User",
        entityId: user.id,
        organizationId: user.organizationId,
        hotelId: user.hotelId ?? undefined,
        ipAddress: meta.ipAddress,
      });
      throw new ForbiddenException(
        "Compte temporairement verrouille suite a plusieurs echecs de connexion. Reessayez plus tard.",
      );
    }

    const passwordValid = await this.passwordService.verify(password, user.passwordHash);
    if (!passwordValid) {
      await this.registerFailedLogin(user, meta);
      throw invalidCredentials();
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), failedLoginAttempts: 0, lockedUntil: null },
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

  /**
   * Toujours repond avec succes, meme si l'email est inconnu (anti
   * enumeration de comptes). Le token en clair n'est jamais renvoye dans la
   * reponse HTTP : il n'est transmis qu'via la notification (email en
   * production, journalise en developpement faute de fournisseur SMTP).
   */
  async forgotPassword(email: string, meta: RequestMeta): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) {
      return;
    }

    const plainToken = this.hmacService.generateOpaqueToken();
    const tokenHash = this.hmacService.hash(this.refreshSecret, plainToken);

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MINUTES * 60 * 1000),
        ipAddress: meta.ipAddress,
      },
    });

    await this.notificationService.send({
      userId: user.id,
      channel: NotificationChannel.EMAIL,
      title: "Reinitialisation de votre mot de passe",
      body: `Votre code de reinitialisation (valable ${PASSWORD_RESET_TOKEN_TTL_MINUTES} min) : ${plainToken}`,
    });

    await this.auditService.log({
      action: "auth.password_reset.requested",
      entityType: "User",
      entityId: user.id,
      organizationId: user.organizationId,
      userId: user.id,
      ipAddress: meta.ipAddress,
    });
  }

  async resetPassword(token: string, newPassword: string, meta: RequestMeta): Promise<void> {
    const tokenHash = this.hmacService.hash(this.refreshSecret, token);
    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    const invalidToken = () => new UnauthorizedException("Lien de reinitialisation invalide ou expire");

    if (!resetToken || resetToken.usedAt || resetToken.expiresAt < new Date()) {
      throw invalidToken();
    }

    const passwordHash = await this.passwordService.hash(newPassword);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: resetToken.id },
        data: { usedAt: new Date() },
      }),
      // Un changement de mot de passe revoque toutes les sessions actives.
      this.prisma.refreshToken.updateMany({
        where: { userId: resetToken.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.auditService.log({
      action: "auth.password_reset.completed",
      entityType: "User",
      entityId: resetToken.userId,
      userId: resetToken.userId,
      ipAddress: meta.ipAddress,
    });
  }

  private async registerFailedLogin(
    user: { id: string; organizationId: string; hotelId: string | null; failedLoginAttempts: number },
    meta: RequestMeta,
  ): Promise<void> {
    const attempts = user.failedLoginAttempts + 1;
    const shouldLock = attempts >= MAX_FAILED_LOGIN_ATTEMPTS;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: shouldLock ? 0 : attempts,
        lockedUntil: shouldLock
          ? new Date(Date.now() + ACCOUNT_LOCKOUT_DURATION_MINUTES * 60 * 1000)
          : undefined,
      },
    });

    await this.auditService.log({
      action: shouldLock ? "auth.account_locked" : "auth.login.failed",
      entityType: "User",
      entityId: user.id,
      organizationId: user.organizationId,
      hotelId: user.hotelId ?? undefined,
      ipAddress: meta.ipAddress,
      metadata: { attempts },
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
