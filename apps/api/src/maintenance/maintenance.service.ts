import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { MAINTENANCE_STATUS, ROOM_STATUS } from "@erp-hotels/shared";
import type { CreateMaintenanceTicketDto } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";

const VALID_TRANSITIONS: Record<string, string[]> = {
  [MAINTENANCE_STATUS.OPEN]: [MAINTENANCE_STATUS.IN_PROGRESS],
  [MAINTENANCE_STATUS.IN_PROGRESS]: [MAINTENANCE_STATUS.RESOLVED],
  [MAINTENANCE_STATUS.RESOLVED]: [MAINTENANCE_STATUS.CLOSED, MAINTENANCE_STATUS.IN_PROGRESS],
  [MAINTENANCE_STATUS.CLOSED]: [],
};

@Injectable()
export class MaintenanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateMaintenanceTicketDto, hotelId: string, actorUserId: string) {
    if (dto.roomId) {
      const room = await this.prisma.room.findFirst({ where: { id: dto.roomId, hotelId } });
      if (!room) {
        throw new NotFoundException("Chambre introuvable dans cet etablissement");
      }
    }

    const ticket = await this.prisma.maintenanceTicket.create({
      data: {
        hotelId,
        roomId: dto.roomId,
        title: dto.title,
        description: dto.description,
        priority: dto.priority,
        reportedByUserId: actorUserId,
      },
    });

    // Une panne signalee met immediatement la chambre hors-vente.
    if (dto.roomId) {
      await this.prisma.room.update({
        where: { id: dto.roomId },
        data: { status: ROOM_STATUS.OUT_OF_SERVICE },
      });
    }

    await this.auditService.log({
      action: "maintenance.ticket_created",
      entityType: "MaintenanceTicket",
      entityId: ticket.id,
      hotelId,
      userId: actorUserId,
      metadata: { priority: dto.priority },
    });

    return ticket;
  }

  async listByHotel(hotelId: string) {
    return this.prisma.maintenanceTicket.findMany({
      where: { hotelId },
      include: { room: true, assignedToUser: true, reportedByUser: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async updateStatus(
    ticketId: string,
    hotelId: string,
    status: string,
    actorUserId: string,
    assignedToUserId?: string,
  ) {
    const ticket = await this.prisma.maintenanceTicket.findFirst({
      where: { id: ticketId, hotelId },
    });
    if (!ticket) {
      throw new NotFoundException("Ticket introuvable");
    }

    const allowedNextStates = VALID_TRANSITIONS[ticket.status] ?? [];
    if (!allowedNextStates.includes(status)) {
      throw new ForbiddenException(`Transition invalide : ${ticket.status} -> ${status}`);
    }

    const updated = await this.prisma.maintenanceTicket.update({
      where: { id: ticketId },
      data: {
        status,
        assignedToUserId: assignedToUserId ?? ticket.assignedToUserId,
        resolvedAt: status === MAINTENANCE_STATUS.RESOLVED ? new Date() : ticket.resolvedAt,
      },
    });

    // Une fois la panne resolue, la chambre redevient disponible (a nettoyer au besoin).
    if (status === MAINTENANCE_STATUS.RESOLVED && ticket.roomId) {
      await this.prisma.room.update({
        where: { id: ticket.roomId },
        data: { status: ROOM_STATUS.DIRTY },
      });
    }

    await this.auditService.log({
      action: "maintenance.status_updated",
      entityType: "MaintenanceTicket",
      entityId: ticketId,
      hotelId,
      userId: actorUserId,
      metadata: { from: ticket.status, to: status },
    });

    return updated;
  }
}
