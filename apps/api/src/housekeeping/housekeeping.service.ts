import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { HOUSEKEEPING_STATUS, ROOM_STATUS } from "@erp-hotels/shared";
import type { CreateHousekeepingTaskDto } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";

const VALID_TRANSITIONS: Record<string, string[]> = {
  [HOUSEKEEPING_STATUS.PENDING]: [HOUSEKEEPING_STATUS.IN_PROGRESS],
  [HOUSEKEEPING_STATUS.IN_PROGRESS]: [HOUSEKEEPING_STATUS.DONE],
  [HOUSEKEEPING_STATUS.DONE]: [HOUSEKEEPING_STATUS.VERIFIED],
  [HOUSEKEEPING_STATUS.VERIFIED]: [],
};

@Injectable()
export class HousekeepingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateHousekeepingTaskDto, hotelId: string, actorUserId: string) {
    const room = await this.prisma.room.findFirst({ where: { id: dto.roomId, hotelId } });
    if (!room) {
      throw new NotFoundException("Chambre introuvable dans cet etablissement");
    }

    const task = await this.prisma.housekeepingTask.create({
      data: { hotelId, roomId: dto.roomId, type: dto.type, notes: dto.notes },
    });

    await this.auditService.log({
      action: "housekeeping.task_created",
      entityType: "HousekeepingTask",
      entityId: task.id,
      hotelId,
      userId: actorUserId,
    });

    return task;
  }

  async listByHotel(hotelId: string) {
    return this.prisma.housekeepingTask.findMany({
      where: { hotelId },
      include: { room: true, assignedToUser: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async updateStatus(
    taskId: string,
    hotelId: string,
    status: string,
    actorUserId: string,
    assignedToUserId?: string,
  ) {
    const task = await this.prisma.housekeepingTask.findFirst({ where: { id: taskId, hotelId } });
    if (!task) {
      throw new NotFoundException("Tache introuvable");
    }

    const allowedNextStates = VALID_TRANSITIONS[task.status] ?? [];
    if (!allowedNextStates.includes(status)) {
      throw new ForbiddenException(
        `Transition invalide : ${task.status} -> ${status}`,
      );
    }

    const updated = await this.prisma.housekeepingTask.update({
      where: { id: taskId },
      data: {
        status,
        assignedToUserId: assignedToUserId ?? task.assignedToUserId,
        completedAt: status === HOUSEKEEPING_STATUS.DONE ? new Date() : task.completedAt,
      },
    });

    // Des que le menage est termine, la chambre redevient vendable.
    if (status === HOUSEKEEPING_STATUS.DONE) {
      const room = await this.prisma.room.findUnique({ where: { id: task.roomId } });
      if (room && (room.status === ROOM_STATUS.DIRTY || room.status === ROOM_STATUS.CLEANING)) {
        await this.prisma.room.update({
          where: { id: task.roomId },
          data: { status: ROOM_STATUS.AVAILABLE },
        });
      }
    }

    await this.auditService.log({
      action: "housekeeping.status_updated",
      entityType: "HousekeepingTask",
      entityId: taskId,
      hotelId,
      userId: actorUserId,
      metadata: { from: task.status, to: status },
    });

    return updated;
  }
}
