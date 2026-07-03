import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { RESERVATION_STATUS, ROOM_STATUS } from "@erp-hotels/shared";
import { ReservationsService } from "./reservations.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";
import type { InvoicesService } from "../billing/invoices.service";

describe("ReservationsService", () => {
  const HOTEL_ID = "hotel-1";
  const ROOM_ID = "room-1";
  const ORG_ID = "org-1";

  function buildBaseDto() {
    return {
      hotelId: HOTEL_ID,
      roomId: ROOM_ID,
      guest: { firstName: "Jean", lastName: "Mballa", phone: "677000000" },
      checkInDate: new Date("2026-08-01T12:00:00Z"),
      checkOutDate: new Date("2026-08-03T12:00:00Z"),
      adults: 2,
      children: 0,
    };
  }

  function buildPrismaMock(overrides: Record<string, unknown> = {}) {
    return {
      room: {
        findFirst: jest.fn().mockResolvedValue({ id: ROOM_ID, hotelId: HOTEL_ID, status: ROOM_STATUS.AVAILABLE }),
        findUnique: jest.fn().mockResolvedValue({ id: ROOM_ID, baseRate: "15000" }),
        update: jest.fn().mockResolvedValue({ id: ROOM_ID }),
      },
      reservation: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: "res-1", ...data })),
        update: jest.fn().mockResolvedValue({ id: "res-1", status: RESERVATION_STATUS.CHECKED_IN }),
      },
      guest: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: "guest-1" }),
      },
      housekeepingTask: {
        create: jest.fn().mockResolvedValue({ id: "task-1" }),
      },
      $transaction: jest.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
      ...overrides,
    } as unknown as PrismaService;
  }

  function buildAuditMock(): AuditService {
    return { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  }

  function buildInvoicesMock(): InvoicesService {
    return {
      openFolioForReservation: jest.fn().mockResolvedValue({ id: "invoice-1" }),
      ensureRoomChargeLine: jest.fn().mockResolvedValue(undefined),
    } as unknown as InvoicesService;
  }

  describe("create", () => {
    it("throws NotFoundException when the room does not belong to the hotel", async () => {
      const prisma = buildPrismaMock({
        room: { findFirst: jest.fn().mockResolvedValue(null), update: jest.fn() },
      });
      const service = new ReservationsService(prisma, buildAuditMock(), buildInvoicesMock());

      await expect(
        service.create(buildBaseDto(), HOTEL_ID, "user-1", ORG_ID),
      ).rejects.toThrow(NotFoundException);
    });

    it("throws ConflictException when the room already has an overlapping reservation", async () => {
      const prisma = buildPrismaMock({
        reservation: {
          findFirst: jest.fn().mockResolvedValue({ id: "existing-res" }),
          create: jest.fn(),
          update: jest.fn(),
        },
      });
      const service = new ReservationsService(prisma, buildAuditMock(), buildInvoicesMock());

      await expect(
        service.create(buildBaseDto(), HOTEL_ID, "user-1", ORG_ID),
      ).rejects.toThrow(ConflictException);
    });

    it("reuses an existing guest found by phone instead of creating a duplicate", async () => {
      const prisma = buildPrismaMock({
        guest: {
          findFirst: jest.fn().mockResolvedValue({ id: "existing-guest" }),
          create: jest.fn(),
        },
      });
      const service = new ReservationsService(prisma, buildAuditMock(), buildInvoicesMock());

      const reservation = await service.create(buildBaseDto(), HOTEL_ID, "user-1", ORG_ID);

      expect(prisma.guest.create).not.toHaveBeenCalled();
      expect(reservation).toMatchObject({ guestId: "existing-guest", status: RESERVATION_STATUS.CONFIRMED });
    });

    it("creates the reservation as CONFIRMED when the room is available", async () => {
      const prisma = buildPrismaMock();
      const service = new ReservationsService(prisma, buildAuditMock(), buildInvoicesMock());

      const reservation = await service.create(buildBaseDto(), HOTEL_ID, "user-1", ORG_ID);

      expect(reservation).toMatchObject({ status: RESERVATION_STATUS.CONFIRMED, hotelId: HOTEL_ID });
    });
  });

  describe("checkIn", () => {
    it("rejects check-in when the reservation is not CONFIRMED", async () => {
      const prisma = buildPrismaMock({
        reservation: {
          findFirst: jest.fn().mockResolvedValue({ id: "res-1", status: RESERVATION_STATUS.PENDING, roomId: ROOM_ID, guestId: "guest-1" }),
          create: jest.fn(),
          update: jest.fn(),
        },
      });
      const service = new ReservationsService(prisma, buildAuditMock(), buildInvoicesMock());

      await expect(service.checkIn("res-1", HOTEL_ID, "user-1")).rejects.toThrow(ForbiddenException);
    });

    it("moves the reservation to CHECKED_IN, the room to OCCUPIED, and opens the folio", async () => {
      const prisma = buildPrismaMock({
        reservation: {
          findFirst: jest.fn().mockResolvedValue({ id: "res-1", status: RESERVATION_STATUS.CONFIRMED, roomId: ROOM_ID, guestId: "guest-1" }),
          create: jest.fn(),
          update: jest.fn().mockResolvedValue({ id: "res-1", status: RESERVATION_STATUS.CHECKED_IN }),
        },
      });
      const invoicesService = buildInvoicesMock();
      const service = new ReservationsService(prisma, buildAuditMock(), invoicesService);

      const result = await service.checkIn("res-1", HOTEL_ID, "user-1");

      expect(result.status).toBe(RESERVATION_STATUS.CHECKED_IN);
      expect(prisma.room.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: ROOM_STATUS.OCCUPIED } }),
      );
      expect(invoicesService.openFolioForReservation).toHaveBeenCalledWith("res-1", HOTEL_ID, "guest-1");
    });
  });

  describe("checkOut", () => {
    it("rejects check-out when the reservation is not CHECKED_IN", async () => {
      const prisma = buildPrismaMock({
        reservation: {
          findFirst: jest.fn().mockResolvedValue({ id: "res-1", status: RESERVATION_STATUS.CONFIRMED, roomId: ROOM_ID, guestId: "guest-1" }),
          create: jest.fn(),
          update: jest.fn(),
        },
      });
      const service = new ReservationsService(prisma, buildAuditMock(), buildInvoicesMock());

      await expect(service.checkOut("res-1", HOTEL_ID, "user-1")).rejects.toThrow(ForbiddenException);
    });

    it("moves the room to DIRTY, creates a housekeeping task and charges the stay", async () => {
      const checkInDate = new Date("2026-08-01T12:00:00Z");
      const checkOutDate = new Date("2026-08-03T12:00:00Z");
      const prisma = buildPrismaMock({
        reservation: {
          findFirst: jest.fn().mockResolvedValue({
            id: "res-1",
            status: RESERVATION_STATUS.CHECKED_IN,
            roomId: ROOM_ID,
            guestId: "guest-1",
            checkInDate,
            checkOutDate,
          }),
          create: jest.fn(),
          update: jest.fn().mockResolvedValue({ id: "res-1", status: RESERVATION_STATUS.CHECKED_OUT }),
        },
      });
      const invoicesService = buildInvoicesMock();
      const service = new ReservationsService(prisma, buildAuditMock(), invoicesService);

      const result = await service.checkOut("res-1", HOTEL_ID, "user-1");

      expect(result.status).toBe(RESERVATION_STATUS.CHECKED_OUT);
      expect(prisma.room.update).toHaveBeenCalledWith(
        expect.objectContaining({ data: { status: ROOM_STATUS.DIRTY } }),
      );
      expect(prisma.housekeepingTask.create).toHaveBeenCalled();
      expect(invoicesService.ensureRoomChargeLine).toHaveBeenCalledWith("invoice-1", 2, "15000", "user-1");
    });
  });

  describe("cancel", () => {
    it("rejects cancellation of an already checked-in reservation", async () => {
      const prisma = buildPrismaMock({
        reservation: {
          findFirst: jest.fn().mockResolvedValue({ id: "res-1", status: RESERVATION_STATUS.CHECKED_IN, roomId: ROOM_ID, guestId: "guest-1" }),
          create: jest.fn(),
          update: jest.fn(),
        },
      });
      const service = new ReservationsService(prisma, buildAuditMock(), buildInvoicesMock());

      await expect(service.cancel("res-1", HOTEL_ID, "user-1")).rejects.toThrow(ForbiddenException);
    });

    it("cancels a pending reservation", async () => {
      const prisma = buildPrismaMock({
        reservation: {
          findFirst: jest.fn().mockResolvedValue({ id: "res-1", status: RESERVATION_STATUS.CONFIRMED, roomId: ROOM_ID, guestId: "guest-1" }),
          create: jest.fn(),
          update: jest.fn().mockResolvedValue({ id: "res-1", status: RESERVATION_STATUS.CANCELLED }),
        },
      });
      const service = new ReservationsService(prisma, buildAuditMock(), buildInvoicesMock());

      const result = await service.cancel("res-1", HOTEL_ID, "user-1");
      expect(result.status).toBe(RESERVATION_STATUS.CANCELLED);
    });
  });
});
