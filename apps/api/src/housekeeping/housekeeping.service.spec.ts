import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { HOUSEKEEPING_STATUS, ROOM_STATUS } from "@erp-hotels/shared";
import { HousekeepingService } from "./housekeeping.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";

describe("HousekeepingService", () => {
  const HOTEL_ID = "hotel-1";
  const TASK_ID = "task-1";
  const ROOM_ID = "room-1";

  function buildAudit(): AuditService {
    return { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  }

  it("throws NotFoundException when the task does not belong to the hotel", async () => {
    const prisma = {
      housekeepingTask: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new HousekeepingService(prisma, buildAudit());

    await expect(
      service.updateStatus(TASK_ID, HOTEL_ID, HOUSEKEEPING_STATUS.IN_PROGRESS, "user-1"),
    ).rejects.toThrow(NotFoundException);
  });

  it("rejects skipping a status (PENDING directly to DONE)", async () => {
    const prisma = {
      housekeepingTask: {
        findFirst: jest.fn().mockResolvedValue({ id: TASK_ID, status: HOUSEKEEPING_STATUS.PENDING, roomId: ROOM_ID }),
      },
    } as unknown as PrismaService;
    const service = new HousekeepingService(prisma, buildAudit());

    await expect(
      service.updateStatus(TASK_ID, HOTEL_ID, HOUSEKEEPING_STATUS.DONE, "user-1"),
    ).rejects.toThrow(ForbiddenException);
  });

  it("puts the room back to AVAILABLE once the task is marked DONE", async () => {
    const roomUpdateMock = jest.fn().mockResolvedValue({});
    const prisma = {
      housekeepingTask: {
        findFirst: jest.fn().mockResolvedValue({ id: TASK_ID, status: HOUSEKEEPING_STATUS.IN_PROGRESS, roomId: ROOM_ID }),
        update: jest.fn().mockResolvedValue({ id: TASK_ID, status: HOUSEKEEPING_STATUS.DONE }),
      },
      room: {
        findUnique: jest.fn().mockResolvedValue({ id: ROOM_ID, status: ROOM_STATUS.DIRTY }),
        update: roomUpdateMock,
      },
    } as unknown as PrismaService;
    const service = new HousekeepingService(prisma, buildAudit());

    await service.updateStatus(TASK_ID, HOTEL_ID, HOUSEKEEPING_STATUS.DONE, "user-1");

    expect(roomUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: ROOM_STATUS.AVAILABLE } }),
    );
  });
});
