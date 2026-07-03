import { ForbiddenException } from "@nestjs/common";
import { MAINTENANCE_STATUS, ROOM_STATUS } from "@erp-hotels/shared";
import { MaintenanceService } from "./maintenance.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";

describe("MaintenanceService", () => {
  const HOTEL_ID = "hotel-1";
  const TICKET_ID = "ticket-1";
  const ROOM_ID = "room-1";

  function buildAudit(): AuditService {
    return { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  }

  it("marks the room OUT_OF_SERVICE as soon as a ticket is created for it", async () => {
    const roomUpdateMock = jest.fn().mockResolvedValue({});
    const prisma = {
      room: { findFirst: jest.fn().mockResolvedValue({ id: ROOM_ID }), update: roomUpdateMock },
      maintenanceTicket: {
        create: jest.fn().mockResolvedValue({ id: TICKET_ID }),
      },
    } as unknown as PrismaService;
    const service = new MaintenanceService(prisma, buildAudit());

    await service.create(
      { roomId: ROOM_ID, title: "Climatiseur en panne", description: "Ne refroidit plus", priority: "HIGH" },
      HOTEL_ID,
      "user-1",
    );

    expect(roomUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: ROOM_STATUS.OUT_OF_SERVICE } }),
    );
  });

  it("rejects closing a ticket that is still OPEN (must go through IN_PROGRESS/RESOLVED)", async () => {
    const prisma = {
      maintenanceTicket: {
        findFirst: jest.fn().mockResolvedValue({ id: TICKET_ID, status: MAINTENANCE_STATUS.OPEN, roomId: ROOM_ID }),
      },
    } as unknown as PrismaService;
    const service = new MaintenanceService(prisma, buildAudit());

    await expect(
      service.updateStatus(TICKET_ID, HOTEL_ID, MAINTENANCE_STATUS.CLOSED, "user-1"),
    ).rejects.toThrow(ForbiddenException);
  });

  it("puts the room back to DIRTY (needs cleaning) once the ticket is RESOLVED", async () => {
    const roomUpdateMock = jest.fn().mockResolvedValue({});
    const prisma = {
      maintenanceTicket: {
        findFirst: jest.fn().mockResolvedValue({ id: TICKET_ID, status: MAINTENANCE_STATUS.IN_PROGRESS, roomId: ROOM_ID }),
        update: jest.fn().mockResolvedValue({ id: TICKET_ID, status: MAINTENANCE_STATUS.RESOLVED }),
      },
      room: { update: roomUpdateMock },
    } as unknown as PrismaService;
    const service = new MaintenanceService(prisma, buildAudit());

    await service.updateStatus(TICKET_ID, HOTEL_ID, MAINTENANCE_STATUS.RESOLVED, "user-1");

    expect(roomUpdateMock).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: ROOM_STATUS.DIRTY } }),
    );
  });
});
