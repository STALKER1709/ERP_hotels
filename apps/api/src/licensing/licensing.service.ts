import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  LICENSE_GRACE_TOKEN_TTL_HOURS,
  LICENSE_STATUS,
  PLAN_DEFAULT_LIMITS,
} from "@erp-hotels/shared";
import type { ActivateLicenseDto, GenerateLicenseDto, ModuleKey } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { HmacService } from "../security/hmac.service";
import { AuditService } from "../audit/audit.service";
import type { EnvConfig } from "../config/env.validation";
import { generateLicenseKey } from "./license-key.util";
import type { EffectiveLimits, LicenseValidationResult } from "./licensing.types";
import type { RequestMeta } from "../auth/auth.service";

@Injectable()
export class LicensingService {
  private readonly signingSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly hmacService: HmacService,
    private readonly auditService: AuditService,
    configService: ConfigService<EnvConfig, true>,
  ) {
    this.signingSecret = configService.get("LICENSE_SIGNING_SECRET", { infer: true });
  }

  async generateLicense(
    dto: GenerateLicenseDto,
    actorUserId: string,
  ): Promise<{ plainKey: string; licenseId: string; expiresAt: Date }> {
    const plan = await this.prisma.plan.findUnique({ where: { code: dto.planCode } });
    if (!plan) {
      throw new NotFoundException("Forfait introuvable");
    }

    const hotel = await this.prisma.hotel.findUnique({ where: { id: dto.hotelId } });
    if (!hotel) {
      throw new NotFoundException("Etablissement introuvable");
    }

    const plainKey = generateLicenseKey(dto.planCode);
    const keyHash = this.hmacService.hash(this.signingSecret, plainKey);

    const license = await this.prisma.license.create({
      data: {
        organizationId: hotel.organizationId,
        planId: plan.id,
        keyHash,
        status: LICENSE_STATUS.ACTIVE,
        expiresAt: dto.expiresAt,
        maxSitesOverride: dto.maxSitesOverride,
        maxRoomsOverride: dto.maxRoomsOverride,
        maxUsersOverride: dto.maxUsersOverride,
      },
    });

    await this.auditService.log({
      action: "license.generated",
      entityType: "License",
      entityId: license.id,
      organizationId: hotel.organizationId,
      userId: actorUserId,
      metadata: { planCode: dto.planCode, expiresAt: dto.expiresAt.toISOString() },
    });

    return { plainKey, licenseId: license.id, expiresAt: license.expiresAt };
  }

  async activateLicense(
    dto: ActivateLicenseDto,
    actorUserId: string,
    meta: RequestMeta,
  ): Promise<LicenseValidationResult> {
    const keyHash = this.hmacService.hash(this.signingSecret, dto.licenseKey);
    const license = await this.prisma.license.findUnique({
      where: { keyHash },
      include: { plan: true },
    });

    if (!license) {
      throw new BadRequestException("Cle de licence invalide");
    }

    const hotel = await this.prisma.hotel.findUnique({ where: { id: dto.hotelId } });
    if (!hotel || hotel.organizationId !== license.organizationId) {
      throw new ForbiddenException("Cette cle n'est pas rattachee a cet etablissement");
    }

    this.assertLicenseUsable(license.status, license.expiresAt);

    const limits = this.computeEffectiveLimits(license);

    const distinctSites = await this.prisma.activation.findMany({
      where: { licenseId: license.id, status: "ACTIVE" },
      distinct: ["hotelId"],
      select: { hotelId: true },
    });
    const isNewSite = !distinctSites.some((a) => a.hotelId === dto.hotelId);
    if (isNewSite && distinctSites.length >= limits.maxSites) {
      throw new ConflictException(
        `Limite de sites atteinte pour ce forfait (${limits.maxSites})`,
      );
    }

    const devicesForSite = await this.prisma.activation.count({
      where: { licenseId: license.id, hotelId: dto.hotelId, status: "ACTIVE" },
    });
    const existingDevice = await this.prisma.activation.findUnique({
      where: {
        licenseId_deviceFingerprint: {
          licenseId: license.id,
          deviceFingerprint: dto.deviceFingerprint,
        },
      },
    });
    if (!existingDevice && devicesForSite >= limits.maxDevicesPerSite) {
      throw new ConflictException(
        `Limite d'appareils atteinte pour ce site (${limits.maxDevicesPerSite})`,
      );
    }

    await this.prisma.activation.upsert({
      where: {
        licenseId_deviceFingerprint: {
          licenseId: license.id,
          deviceFingerprint: dto.deviceFingerprint,
        },
      },
      create: {
        licenseId: license.id,
        hotelId: dto.hotelId,
        deviceFingerprint: dto.deviceFingerprint,
        deviceLabel: dto.deviceLabel,
        ipAddress: meta.ipAddress,
        status: "ACTIVE",
      },
      update: {
        status: "ACTIVE",
        deviceLabel: dto.deviceLabel,
        ipAddress: meta.ipAddress,
        deactivatedAt: null,
      },
    });

    await this.prisma.license.update({
      where: { id: license.id },
      data: { lastValidatedAt: new Date() },
    });

    await this.auditService.log({
      action: "license.activated",
      entityType: "License",
      entityId: license.id,
      organizationId: license.organizationId,
      hotelId: dto.hotelId,
      userId: actorUserId,
      ipAddress: meta.ipAddress,
      metadata: { deviceLabel: dto.deviceLabel },
    });

    return this.buildValidationResult(license, license.plan.code, limits);
  }

  /** Revalide une licence deja activee (appel periodique depuis le client). */
  async revalidate(hotelId: string): Promise<LicenseValidationResult> {
    const hotel = await this.prisma.hotel.findUnique({ where: { id: hotelId } });
    if (!hotel) {
      throw new NotFoundException("Etablissement introuvable");
    }

    const license = await this.prisma.license.findFirst({
      where: { organizationId: hotel.organizationId },
      include: { plan: true },
      orderBy: { createdAt: "desc" },
    });

    if (!license) {
      return { valid: false, reason: "Aucune licence pour cette organisation" };
    }

    try {
      this.assertLicenseUsable(license.status, license.expiresAt);
    } catch (error) {
      return { valid: false, reason: (error as Error).message };
    }

    await this.prisma.license.update({
      where: { id: license.id },
      data: { lastValidatedAt: new Date() },
    });

    const limits = this.computeEffectiveLimits(license);
    return this.buildValidationResult(license, license.plan.code, limits);
  }

  async getEffectiveLimitsForOrganization(organizationId: string): Promise<EffectiveLimits> {
    const license = await this.prisma.license.findFirst({
      where: { organizationId, status: LICENSE_STATUS.ACTIVE },
      include: { plan: true },
      orderBy: { createdAt: "desc" },
    });

    if (!license) {
      throw new ForbiddenException("Aucune licence active pour cette organisation");
    }

    this.assertLicenseUsable(license.status, license.expiresAt);
    return this.computeEffectiveLimits(license);
  }

  /**
   * Licences actives qui expirent dans les `daysAhead` prochains jours et
   * n'ont pas deja recu de relance dans les dernieres 24h (evite le spam si
   * le job tourne plusieurs fois le meme jour).
   */
  async findLicensesExpiringSoon(daysAhead: number) {
    const now = new Date();
    const horizon = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    return this.prisma.license.findMany({
      where: {
        status: LICENSE_STATUS.ACTIVE,
        expiresAt: { gte: now, lte: horizon },
        OR: [{ lastReminderSentAt: null }, { lastReminderSentAt: { lt: oneDayAgo } }],
      },
      include: { organization: true, plan: true },
    });
  }

  async markReminderSent(licenseId: string): Promise<void> {
    await this.prisma.license.update({
      where: { id: licenseId },
      data: { lastReminderSentAt: new Date() },
    });
  }

  async suspendLicense(licenseId: string, actorUserId: string): Promise<void> {
    const license = await this.prisma.license.update({
      where: { id: licenseId },
      data: { status: LICENSE_STATUS.SUSPENDED, suspendedAt: new Date() },
    });
    await this.auditService.log({
      action: "license.suspended",
      entityType: "License",
      entityId: license.id,
      organizationId: license.organizationId,
      userId: actorUserId,
    });
  }

  async revokeLicense(licenseId: string, actorUserId: string): Promise<void> {
    const license = await this.prisma.license.update({
      where: { id: licenseId },
      data: { status: LICENSE_STATUS.REVOKED, revokedAt: new Date() },
    });
    await this.prisma.activation.updateMany({
      where: { licenseId, status: "ACTIVE" },
      data: { status: "REVOKED", deactivatedAt: new Date() },
    });
    await this.auditService.log({
      action: "license.revoked",
      entityType: "License",
      entityId: license.id,
      organizationId: license.organizationId,
      userId: actorUserId,
    });
  }

  async renewLicense(licenseId: string, newExpiresAt: Date, actorUserId: string): Promise<void> {
    const license = await this.prisma.license.update({
      where: { id: licenseId },
      data: { status: LICENSE_STATUS.ACTIVE, expiresAt: newExpiresAt, suspendedAt: null },
    });
    await this.auditService.log({
      action: "license.renewed",
      entityType: "License",
      entityId: license.id,
      organizationId: license.organizationId,
      userId: actorUserId,
      metadata: { newExpiresAt: newExpiresAt.toISOString() },
    });
  }

  private assertLicenseUsable(status: string, expiresAt: Date): void {
    if (status === LICENSE_STATUS.SUSPENDED) {
      throw new ForbiddenException("Licence suspendue");
    }
    if (status === LICENSE_STATUS.REVOKED) {
      throw new ForbiddenException("Licence revoquee");
    }
    if (expiresAt < new Date()) {
      throw new ForbiddenException("Licence expiree");
    }
  }

  private computeEffectiveLimits(license: {
    maxSitesOverride: number | null;
    maxRoomsOverride: number | null;
    maxUsersOverride: number | null;
    plan: {
      maxSites: number;
      maxRooms: number;
      maxUsers: number;
      maxDevicesPerSite: number;
      modules: string[];
    };
  }): EffectiveLimits {
    return {
      maxSites: license.maxSitesOverride ?? license.plan.maxSites,
      maxRooms: license.maxRoomsOverride ?? license.plan.maxRooms,
      maxUsers: license.maxUsersOverride ?? license.plan.maxUsers,
      maxDevicesPerSite: license.plan.maxDevicesPerSite,
      modules: license.plan.modules as ModuleKey[],
    };
  }

  private buildValidationResult(
    license: { id: string; organizationId: string; expiresAt: Date },
    planCode: string,
    limits: EffectiveLimits,
  ): LicenseValidationResult {
    const graceTokenExpiresAt = new Date(
      Date.now() + LICENSE_GRACE_TOKEN_TTL_HOURS * 60 * 60 * 1000,
    );
    const gracePayload = {
      licenseId: license.id,
      organizationId: license.organizationId,
      planCode,
      limits,
      expiresAt: license.expiresAt.toISOString(),
      graceTokenExpiresAt: graceTokenExpiresAt.toISOString(),
    };
    const encoded = Buffer.from(JSON.stringify(gracePayload)).toString("base64url");
    const signature = this.hmacService.hash(this.signingSecret, encoded);
    const graceToken = `${encoded}.${signature}`;

    return {
      valid: true,
      licenseId: license.id,
      organizationId: license.organizationId,
      planCode,
      limits,
      expiresAt: license.expiresAt,
      graceToken,
      graceTokenExpiresAt,
    };
  }
}
