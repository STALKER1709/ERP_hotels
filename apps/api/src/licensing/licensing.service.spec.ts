import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { ConfigService } from "@nestjs/config";
import { LICENSE_STATUS, PlanCode } from "@erp-hotels/shared";
import { LicensingService } from "./licensing.service";
import { HmacService } from "../security/hmac.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";
import type { EnvConfig } from "../config/env.validation";

const SIGNING_SECRET = "test-license-signing-secret-of-32-chars-min";

describe("LicensingService", () => {
  const hmacService = new HmacService();

  function buildConfig(): ConfigService<EnvConfig, true> {
    return { get: jest.fn().mockReturnValue(SIGNING_SECRET) } as unknown as ConfigService<
      EnvConfig,
      true
    >;
  }

  function buildAudit(): AuditService {
    return { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  }

  const plan = {
    id: "plan-pro",
    code: PlanCode.PRO,
    maxSites: 1,
    maxRooms: 120,
    maxUsers: 20,
    maxDevicesPerSite: 2,
    modules: ["RESERVATIONS"],
  };

  const futureDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const pastDate = new Date(Date.now() - 24 * 60 * 60 * 1000);

  describe("generateLicense", () => {
    it("throws NotFoundException when the plan code is unknown", async () => {
      const prisma = {
        plan: { findUnique: jest.fn().mockResolvedValue(null) },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await expect(
        service.generateLicense(
          { hotelId: "hotel-1", planCode: PlanCode.PRO, expiresAt: futureDate },
          "actor-1",
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it("throws NotFoundException when the hotel does not exist", async () => {
      const prisma = {
        plan: { findUnique: jest.fn().mockResolvedValue(plan) },
        hotel: { findUnique: jest.fn().mockResolvedValue(null) },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await expect(
        service.generateLicense(
          { hotelId: "hotel-1", planCode: PlanCode.PRO, expiresAt: futureDate },
          "actor-1",
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it("creates the license with only the key hash persisted, never the plain key", async () => {
      const created: Record<string, unknown> = {};
      const prisma = {
        plan: { findUnique: jest.fn().mockResolvedValue(plan) },
        hotel: { findUnique: jest.fn().mockResolvedValue({ id: "hotel-1", organizationId: "org-1" }) },
        license: {
          create: jest.fn().mockImplementation(({ data }) => {
            Object.assign(created, data);
            return Promise.resolve({ id: "license-1", ...data });
          }),
        },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      const result = await service.generateLicense(
        { hotelId: "hotel-1", planCode: PlanCode.PRO, expiresAt: futureDate },
        "actor-1",
      );

      expect(result.plainKey).toMatch(/^PRO-/);
      expect(created.keyHash).toBe(hmacService.hash(SIGNING_SECRET, result.plainKey));
      expect(created).not.toHaveProperty("plainKey");
    });
  });

  describe("activateLicense", () => {
    const plainKey = "PRO-ABCD-EFGH-JKMN-PQRS";
    const keyHash = hmacService.hash(SIGNING_SECRET, plainKey);

    function buildLicense(overrides: Record<string, unknown> = {}) {
      return {
        id: "license-1",
        organizationId: "org-1",
        keyHash,
        status: LICENSE_STATUS.ACTIVE,
        expiresAt: futureDate,
        maxSitesOverride: null,
        maxRoomsOverride: null,
        maxUsersOverride: null,
        plan,
        ...overrides,
      };
    }

    it("rejects an unknown license key", async () => {
      const prisma = {
        license: { findUnique: jest.fn().mockResolvedValue(null) },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await expect(
        service.activateLicense(
          { licenseKey: "WRONG-KEY", hotelId: "hotel-1", deviceFingerprint: "dev-1", deviceLabel: "PC Reception" },
          "actor-1",
          {},
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it("rejects activation for a hotel outside the license's organization", async () => {
      const prisma = {
        license: { findUnique: jest.fn().mockResolvedValue(buildLicense()) },
        hotel: { findUnique: jest.fn().mockResolvedValue({ id: "hotel-1", organizationId: "another-org" }) },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await expect(
        service.activateLicense(
          { licenseKey: plainKey, hotelId: "hotel-1", deviceFingerprint: "dev-1", deviceLabel: "PC Reception" },
          "actor-1",
          {},
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it("rejects activation of a suspended license", async () => {
      const prisma = {
        license: {
          findUnique: jest.fn().mockResolvedValue(buildLicense({ status: LICENSE_STATUS.SUSPENDED })),
        },
        hotel: { findUnique: jest.fn().mockResolvedValue({ id: "hotel-1", organizationId: "org-1" }) },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await expect(
        service.activateLicense(
          { licenseKey: plainKey, hotelId: "hotel-1", deviceFingerprint: "dev-1", deviceLabel: "PC Reception" },
          "actor-1",
          {},
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it("rejects activation of an expired license", async () => {
      const prisma = {
        license: {
          findUnique: jest.fn().mockResolvedValue(buildLicense({ expiresAt: pastDate })),
        },
        hotel: { findUnique: jest.fn().mockResolvedValue({ id: "hotel-1", organizationId: "org-1" }) },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await expect(
        service.activateLicense(
          { licenseKey: plainKey, hotelId: "hotel-1", deviceFingerprint: "dev-1", deviceLabel: "PC Reception" },
          "actor-1",
          {},
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it("rejects a new site activation once maxSites is reached", async () => {
      const prisma = {
        license: { findUnique: jest.fn().mockResolvedValue(buildLicense()) },
        hotel: { findUnique: jest.fn().mockResolvedValue({ id: "hotel-2", organizationId: "org-1" }) },
        activation: {
          findMany: jest.fn().mockResolvedValue([{ hotelId: "hotel-1" }]),
          count: jest.fn(),
          findUnique: jest.fn(),
          upsert: jest.fn(),
        },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await expect(
        service.activateLicense(
          { licenseKey: plainKey, hotelId: "hotel-2", deviceFingerprint: "dev-1", deviceLabel: "PC Reception" },
          "actor-1",
          {},
        ),
      ).rejects.toThrow(ConflictException);
    });

    it("rejects a new device once maxDevicesPerSite is reached", async () => {
      const prisma = {
        license: { findUnique: jest.fn().mockResolvedValue(buildLicense()) },
        hotel: { findUnique: jest.fn().mockResolvedValue({ id: "hotel-1", organizationId: "org-1" }) },
        activation: {
          findMany: jest.fn().mockResolvedValue([{ hotelId: "hotel-1" }]),
          count: jest.fn().mockResolvedValue(2),
          findUnique: jest.fn().mockResolvedValue(null),
          upsert: jest.fn(),
        },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await expect(
        service.activateLicense(
          { licenseKey: plainKey, hotelId: "hotel-1", deviceFingerprint: "dev-new", deviceLabel: "Tablette caisse" },
          "actor-1",
          {},
        ),
      ).rejects.toThrow(ConflictException);
    });

    it("activates successfully within limits and returns a signed grace token", async () => {
      const prisma = {
        license: {
          findUnique: jest.fn().mockResolvedValue(buildLicense()),
          update: jest.fn().mockResolvedValue({}),
        },
        hotel: { findUnique: jest.fn().mockResolvedValue({ id: "hotel-1", organizationId: "org-1" }) },
        activation: {
          findMany: jest.fn().mockResolvedValue([]),
          count: jest.fn().mockResolvedValue(0),
          findUnique: jest.fn().mockResolvedValue(null),
          upsert: jest.fn().mockResolvedValue({}),
        },
      } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      const result = await service.activateLicense(
        { licenseKey: plainKey, hotelId: "hotel-1", deviceFingerprint: "dev-1", deviceLabel: "PC Reception" },
        "actor-1",
        { ipAddress: "127.0.0.1" },
      );

      expect(result.valid).toBe(true);
      expect(result.graceToken).toBeDefined();
      expect(result.limits?.maxSites).toBe(plan.maxSites);
    });
  });

  describe("findLicensesExpiringSoon", () => {
    it("queries only ACTIVE licenses expiring within the given horizon", async () => {
      const findManyMock = jest.fn().mockResolvedValue([]);
      const prisma = { license: { findMany: findManyMock } } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await service.findLicensesExpiringSoon(15);

      expect(findManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ status: LICENSE_STATUS.ACTIVE }),
        }),
      );
    });

    it("marks the license as reminded", async () => {
      const updateMock = jest.fn().mockResolvedValue({});
      const prisma = { license: { update: updateMock } } as unknown as PrismaService;
      const service = new LicensingService(prisma, hmacService, buildAudit(), buildConfig());

      await service.markReminderSent("license-1");

      expect(updateMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: "license-1" },
          data: expect.objectContaining({ lastReminderSentAt: expect.any(Date) }),
        }),
      );
    });
  });
});
