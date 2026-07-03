import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ROOM_STATUS } from "@erp-hotels/shared";
import type { CreateRoomDto } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { LicensingService } from "../licensing/licensing.service";

@Injectable()
export class RoomsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly licensingService: LicensingService,
  ) {}

  async create(dto: CreateRoomDto, actorUserId: string) {
    const hotel = await this.prisma.hotel.findUnique({ where: { id: dto.hotelId } });
    if (!hotel) {
      throw new NotFoundException("Etablissement introuvable");
    }

    const limits = await this.licensingService.getEffectiveLimitsForOrganization(
      hotel.organizationId,
    );

    const roomCountForOrg = await this.prisma.room.count({
      where: { hotel: { organizationId: hotel.organizationId } },
    });
    if (roomCountForOrg >= limits.maxRooms) {
      throw new ForbiddenException(
        `Limite de chambres atteinte pour le forfait actuel (${limits.maxRooms})`,
      );
    }

    const existing = await this.prisma.room.findUnique({
      where: { hotelId_number: { hotelId: dto.hotelId, number: dto.number } },
    });
    if (existing) {
      throw new ConflictException("Une chambre porte deja ce numero dans cet etablissement");
    }

    const room = await this.prisma.room.create({
      data: {
        hotelId: dto.hotelId,
        number: dto.number,
        floor: dto.floor,
        type: dto.type,
        capacity: dto.capacity,
        baseRate: dto.baseRate,
      },
    });

    await this.auditService.log({
      action: "room.created",
      entityType: "Room",
      entityId: room.id,
      hotelId: dto.hotelId,
      organizationId: hotel.organizationId,
      userId: actorUserId,
    });

    return room;
  }

  async listByHotel(hotelId: string) {
    return this.prisma.room.findMany({
      where: { hotelId },
      orderBy: { number: "asc" },
    });
  }

  async updateStatus(roomId: string, hotelId: string, status: string, actorUserId: string) {
    const room = await this.prisma.room.findFirst({ where: { id: roomId, hotelId } });
    if (!room) {
      throw new NotFoundException("Chambre introuvable");
    }

    const updated = await this.prisma.room.update({
      where: { id: roomId },
      data: { status },
    });

    await this.auditService.log({
      action: "room.status_updated",
      entityType: "Room",
      entityId: roomId,
      hotelId,
      userId: actorUserId,
      metadata: { from: room.status, to: status },
    });

    return updated;
  }
}

export const ROOM_STATUS_VALUES = Object.values(ROOM_STATUS);
