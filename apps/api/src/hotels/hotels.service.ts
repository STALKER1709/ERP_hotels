import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { DEFAULT_ROLE_PERMISSIONS, RoleName } from "@erp-hotels/shared";
import type { CreateHotelDto, OnboardHotelDto } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { PasswordService } from "../security/password.service";
import { AuditService } from "../audit/audit.service";
import { LicensingService } from "../licensing/licensing.service";

@Injectable()
export class HotelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordService: PasswordService,
    private readonly auditService: AuditService,
    private readonly licensingService: LicensingService,
  ) {}

  /**
   * Cree une nouvelle organisation cliente avec son premier hotel, son
   * compte administrateur et genere la cle de licence associee. Reserve a
   * l'equipe plateforme (SUPER_ADMIN).
   */
  async onboard(dto: OnboardHotelDto, actorUserId: string) {
    const existingAdmin = await this.prisma.user.findUnique({
      where: { email: dto.admin.email },
    });
    if (existingAdmin) {
      throw new ConflictException("Un utilisateur existe deja avec cet email");
    }

    const passwordHash = await this.passwordService.hash(dto.admin.password);

    const { organizationId, hotelId, adminUserId } = await this.prisma.$transaction(
      async (tx) => {
        const organization = await tx.organization.create({
          data: { name: dto.organizationName },
        });

        const roles = await Promise.all(
          (Object.keys(DEFAULT_ROLE_PERMISSIONS) as RoleName[]).map((roleName) =>
            tx.role.create({
              data: {
                organizationId: organization.id,
                name: roleName,
                permissions: DEFAULT_ROLE_PERMISSIONS[roleName],
                isSystem: true,
              },
            }),
          ),
        );
        const adminRole = roles.find((r) => r.name === RoleName.HOTEL_ADMIN);
        if (!adminRole) {
          throw new Error("Role HOTEL_ADMIN manquant apres seed");
        }

        const hotel = await tx.hotel.create({
          data: {
            organizationId: organization.id,
            name: dto.hotel.name,
            city: dto.hotel.city,
            address: dto.hotel.address,
            phone: dto.hotel.phone,
          },
        });

        const adminUser = await tx.user.create({
          data: {
            organizationId: organization.id,
            hotelId: hotel.id,
            roleId: adminRole.id,
            email: dto.admin.email,
            passwordHash,
            firstName: dto.admin.firstName,
            lastName: dto.admin.lastName,
          },
        });

        return {
          organizationId: organization.id,
          hotelId: hotel.id,
          adminUserId: adminUser.id,
        };
      },
    );

    const license = await this.licensingService.generateLicense(
      {
        hotelId,
        planCode: dto.planCode,
        expiresAt: dto.licenseExpiresAt,
      },
      actorUserId,
    );

    await this.auditService.log({
      action: "hotel.onboarded",
      entityType: "Hotel",
      entityId: hotelId,
      organizationId,
      userId: actorUserId,
      metadata: { planCode: dto.planCode },
    });

    return {
      organizationId,
      hotelId,
      adminUserId,
      license,
    };
  }

  /** Ajoute un site supplementaire a une organisation existante (multi-site Enterprise). */
  async createAdditionalSite(dto: CreateHotelDto, organizationId: string, actorUserId: string) {
    const limits = await this.licensingService.getEffectiveLimitsForOrganization(organizationId);
    const existingSites = await this.prisma.hotel.count({ where: { organizationId } });

    if (existingSites >= limits.maxSites) {
      throw new ForbiddenException(
        `Limite de sites atteinte pour le forfait actuel (${limits.maxSites})`,
      );
    }

    const hotel = await this.prisma.hotel.create({
      data: {
        organizationId,
        name: dto.name,
        city: dto.city,
        address: dto.address,
        phone: dto.phone,
      },
    });

    await this.auditService.log({
      action: "hotel.created",
      entityType: "Hotel",
      entityId: hotel.id,
      organizationId,
      hotelId: hotel.id,
      userId: actorUserId,
    });

    return hotel;
  }

  async findById(hotelId: string) {
    const hotel = await this.prisma.hotel.findUnique({ where: { id: hotelId } });
    if (!hotel) {
      throw new NotFoundException("Etablissement introuvable");
    }
    return hotel;
  }

  async listByOrganization(organizationId: string) {
    return this.prisma.hotel.findMany({
      where: { organizationId },
      orderBy: { createdAt: "asc" },
    });
  }
}
