import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import type { JwtService } from "@nestjs/jwt";
import { AuthService } from "./auth.service";
import { PasswordService } from "../security/password.service";
import { HmacService } from "../security/hmac.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";
import type { NotificationService } from "../notifications/notification.service";
import type { EnvConfig } from "../config/env.validation";

const REFRESH_SECRET = "test-refresh-secret-of-at-least-32-characters";

describe("AuthService", () => {
  const passwordService = new PasswordService();
  const hmacService = new HmacService();

  function buildConfig(): ConfigService<EnvConfig, true> {
    return { get: jest.fn().mockReturnValue(REFRESH_SECRET) } as unknown as ConfigService<
      EnvConfig,
      true
    >;
  }

  function buildJwt(): JwtService {
    return { sign: jest.fn().mockReturnValue("signed.access.token") } as unknown as JwtService;
  }

  function buildAudit(): AuditService {
    return { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  }

  function buildNotifications(): NotificationService {
    return { send: jest.fn().mockResolvedValue(undefined) } as unknown as NotificationService;
  }

  async function buildActiveUser(password: string, overrides: Record<string, unknown> = {}) {
    return {
      id: "user-1",
      email: "reception@hotel.cm",
      isActive: true,
      passwordHash: await passwordService.hash(password),
      firstName: "Awa",
      lastName: "Ngo",
      organizationId: "org-1",
      hotelId: "hotel-1",
      role: { name: "RECEPTION" },
      failedLoginAttempts: 0,
      lockedUntil: null,
      ...overrides,
    };
  }

  function buildService(prisma: PrismaService, audit: AuditService = buildAudit()) {
    return new AuthService(
      prisma,
      buildJwt(),
      passwordService,
      hmacService,
      audit,
      buildNotifications(),
      buildConfig(),
    );
  }

  it("rejects login with an unknown email without revealing that the account is missing", async () => {
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    await expect(service.login("nobody@hotel.cm", "whatever", {})).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it("rejects login with a wrong password and audits the failed attempt", async () => {
    const user = await buildActiveUser("CorrectHorseBattery9!");
    const audit = buildAudit();
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn() },
    } as unknown as PrismaService;
    const service = buildService(prisma, audit);

    await expect(service.login(user.email, "WrongPassword!", {})).rejects.toThrow(
      UnauthorizedException,
    );
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: "auth.login.failed" }));
  });

  it("locks the account after reaching the maximum number of failed attempts", async () => {
    const user = await buildActiveUser("CorrectHorseBattery9!", { failedLoginAttempts: 4 });
    const audit = buildAudit();
    const updateMock = jest.fn().mockResolvedValue(user);
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user), update: updateMock },
    } as unknown as PrismaService;
    const service = buildService(prisma, audit);

    await expect(service.login(user.email, "WrongPassword!", {})).rejects.toThrow(
      UnauthorizedException,
    );

    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ failedLoginAttempts: 0, lockedUntil: expect.any(Date) }),
      }),
    );
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: "auth.account_locked" }));
  });

  it("rejects login while the account is still locked, even with the correct password", async () => {
    const user = await buildActiveUser("CorrectHorseBattery9!", {
      lockedUntil: new Date(Date.now() + 60_000),
    });
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    await expect(service.login(user.email, "CorrectHorseBattery9!", {})).rejects.toThrow(
      ForbiddenException,
    );
  });

  it("issues an access token and a refresh token on successful login", async () => {
    const user = await buildActiveUser("CorrectHorseBattery9!");
    let storedTokenHash: string | undefined;
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user), update: jest.fn().mockResolvedValue(user) },
      refreshToken: {
        create: jest.fn().mockImplementation(({ data }) => {
          storedTokenHash = data.tokenHash;
          return Promise.resolve({ id: "rt-1", ...data });
        }),
      },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    const result = await service.login(user.email, "CorrectHorseBattery9!", {});

    expect(result.accessToken).toBe("signed.access.token");
    expect(result.refreshToken).toBeDefined();
    expect(storedTokenHash).toBe(hmacService.hash(REFRESH_SECRET, result.refreshToken));
  });

  it("detects refresh token reuse and revokes all sessions defensively", async () => {
    const user = await buildActiveUser("CorrectHorseBattery9!");
    const audit = buildAudit();
    const updateManyMock = jest.fn().mockResolvedValue({ count: 2 });
    const prisma = {
      refreshToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: "rt-1",
          userId: user.id,
          revokedAt: new Date(),
          expiresAt: new Date(Date.now() + 1000),
          user,
        }),
        updateMany: updateManyMock,
      },
    } as unknown as PrismaService;
    const service = buildService(prisma, audit);

    await expect(service.refresh("some-reused-token", {})).rejects.toThrow(UnauthorizedException);
    expect(updateManyMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: user.id, revokedAt: null } }),
    );
    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: "auth.refresh.reuse_detected" }),
    );
  });

  it("rejects an expired refresh token", async () => {
    const user = await buildActiveUser("CorrectHorseBattery9!");
    const prisma = {
      refreshToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: "rt-1",
          userId: user.id,
          revokedAt: null,
          expiresAt: new Date(Date.now() - 1000),
          user,
        }),
      },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    await expect(service.refresh("expired-token", {})).rejects.toThrow(UnauthorizedException);
  });

  it("rotates the refresh token on a valid refresh", async () => {
    const user = await buildActiveUser("CorrectHorseBattery9!");
    const updateMock = jest.fn().mockResolvedValue({});
    const createMock = jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: "rt-2", ...data }));
    const prisma = {
      refreshToken: {
        findUnique: jest.fn().mockResolvedValue({
          id: "rt-1",
          userId: user.id,
          revokedAt: null,
          expiresAt: new Date(Date.now() + 100_000),
          user,
        }),
        update: updateMock,
        create: createMock,
      },
    } as unknown as PrismaService;
    const service = buildService(prisma);

    const result = await service.refresh("valid-token", {});

    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "rt-1" } }),
    );
    expect(result.accessToken).toBe("signed.access.token");
    expect(createMock).toHaveBeenCalled();
  });

  describe("forgotPassword / resetPassword", () => {
    it("does nothing and does not throw when the email is unknown (anti-enumeration)", async () => {
      const prisma = {
        user: { findUnique: jest.fn().mockResolvedValue(null) },
      } as unknown as PrismaService;
      const service = buildService(prisma);

      await expect(service.forgotPassword("unknown@hotel.cm", {})).resolves.toBeUndefined();
    });

    it("creates a reset token and sends a notification when the user exists", async () => {
      const user = await buildActiveUser("CorrectHorseBattery9!");
      const notifications = buildNotifications();
      const createMock = jest.fn().mockResolvedValue({});
      const prisma = {
        user: { findUnique: jest.fn().mockResolvedValue(user) },
        passwordResetToken: { create: createMock },
      } as unknown as PrismaService;
      const service = new AuthService(
        prisma,
        buildJwt(),
        passwordService,
        hmacService,
        buildAudit(),
        notifications,
        buildConfig(),
      );

      await service.forgotPassword(user.email, {});

      expect(createMock).toHaveBeenCalled();
      expect(notifications.send).toHaveBeenCalledWith(
        expect.objectContaining({ userId: user.id, channel: "EMAIL" }),
      );
    });

    it("rejects an expired or already-used reset token", async () => {
      const prisma = {
        passwordResetToken: {
          findUnique: jest.fn().mockResolvedValue({
            id: "reset-1",
            userId: "user-1",
            usedAt: new Date(),
            expiresAt: new Date(Date.now() + 100_000),
          }),
        },
      } as unknown as PrismaService;
      const service = buildService(prisma);

      await expect(
        service.resetPassword("some-token", "NewPassword9!", {}),
      ).rejects.toThrow(UnauthorizedException);
    });

    it("updates the password and revokes all refresh tokens on a valid reset", async () => {
      const transactionMock = jest.fn((ops: Promise<unknown>[]) => Promise.all(ops));
      const prisma = {
        passwordResetToken: {
          findUnique: jest.fn().mockResolvedValue({
            id: "reset-1",
            userId: "user-1",
            usedAt: null,
            expiresAt: new Date(Date.now() + 100_000),
          }),
          update: jest.fn().mockResolvedValue({}),
        },
        user: { update: jest.fn().mockResolvedValue({}) },
        refreshToken: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
        $transaction: transactionMock,
      } as unknown as PrismaService;
      const service = buildService(prisma);

      await service.resetPassword("valid-token", "NewPassword9!", {});

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "user-1" } }),
      );
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: "user-1", revokedAt: null } }),
      );
    });
  });
});
