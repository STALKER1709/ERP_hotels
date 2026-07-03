import { UnauthorizedException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import type { JwtService } from "@nestjs/jwt";
import { AuthService } from "./auth.service";
import { PasswordService } from "../security/password.service";
import { HmacService } from "../security/hmac.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";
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

  async function buildActiveUser(password: string) {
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
    };
  }

  it("rejects login with an unknown email without revealing that the account is missing", async () => {
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new AuthService(prisma, buildJwt(), passwordService, hmacService, buildAudit(), buildConfig());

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
    const service = new AuthService(prisma, buildJwt(), passwordService, hmacService, audit, buildConfig());

    await expect(service.login(user.email, "WrongPassword!", {})).rejects.toThrow(
      UnauthorizedException,
    );
    expect(audit.log).toHaveBeenCalledWith(expect.objectContaining({ action: "auth.login.failed" }));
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
    const service = new AuthService(prisma, buildJwt(), passwordService, hmacService, buildAudit(), buildConfig());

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
    const service = new AuthService(prisma, buildJwt(), passwordService, hmacService, audit, buildConfig());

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
    const service = new AuthService(prisma, buildJwt(), passwordService, hmacService, buildAudit(), buildConfig());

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
    const service = new AuthService(prisma, buildJwt(), passwordService, hmacService, buildAudit(), buildConfig());

    const result = await service.refresh("valid-token", {});

    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "rt-1" } }),
    );
    expect(result.accessToken).toBe("signed.access.token");
    expect(createMock).toHaveBeenCalled();
  });
});
