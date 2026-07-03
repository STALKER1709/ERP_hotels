import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { CASH_SESSION_STATUS } from "@erp-hotels/shared";
import { CashSessionsService } from "./cash-sessions.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";

describe("CashSessionsService", () => {
  const HOTEL_ID = "hotel-1";

  function buildAudit(): AuditService {
    return { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  }

  it("rejects opening a session when one is already open for the hotel", async () => {
    const prisma = {
      cashSession: {
        findFirst: jest.fn().mockResolvedValue({ id: "existing-session" }),
      },
    } as unknown as PrismaService;
    const service = new CashSessionsService(prisma, buildAudit());

    await expect(service.open(HOTEL_ID, 5000, "user-1")).rejects.toThrow(ConflictException);
  });

  it("opens a session when none is currently open", async () => {
    const prisma = {
      cashSession: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: "session-1", openingBalance: 5000 }),
      },
    } as unknown as PrismaService;
    const service = new CashSessionsService(prisma, buildAudit());

    const session = await service.open(HOTEL_ID, 5000, "user-1");
    expect(session.id).toBe("session-1");
  });

  it("throws NotFoundException when closing a session that does not exist", async () => {
    const prisma = {
      cashSession: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new CashSessionsService(prisma, buildAudit());

    await expect(service.close("session-1", HOTEL_ID, 10_000, "user-1")).rejects.toThrow(
      NotFoundException,
    );
  });

  it("rejects closing an already closed session", async () => {
    const prisma = {
      cashSession: {
        findFirst: jest.fn().mockResolvedValue({ id: "session-1", status: CASH_SESSION_STATUS.CLOSED }),
      },
    } as unknown as PrismaService;
    const service = new CashSessionsService(prisma, buildAudit());

    await expect(service.close("session-1", HOTEL_ID, 10_000, "user-1")).rejects.toThrow(
      ForbiddenException,
    );
  });

  it("computes a positive discrepancy when the counted cash exceeds the expected balance", async () => {
    const updateMock = jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: "session-1", ...data }));
    const prisma = {
      cashSession: {
        findFirst: jest.fn().mockResolvedValue({
          id: "session-1",
          status: CASH_SESSION_STATUS.OPEN,
          openingBalance: "20000",
        }),
        update: updateMock,
      },
      payment: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: "50000" } }),
      },
    } as unknown as PrismaService;
    const service = new CashSessionsService(prisma, buildAudit());

    // openingBalance 20000 + cash payments 50000 = expected 70000, counted 72000
    const result = await service.close("session-1", HOTEL_ID, 72_000, "user-1");

    expect(result.discrepancy).toBe(2000);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ expectedBalance: 70_000, closingBalance: 72_000 }),
      }),
    );
  });

  it("computes a zero discrepancy when the counted cash matches exactly", async () => {
    const prisma = {
      cashSession: {
        findFirst: jest.fn().mockResolvedValue({
          id: "session-1",
          status: CASH_SESSION_STATUS.OPEN,
          openingBalance: "10000",
        }),
        update: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: "session-1", ...data })),
      },
      payment: {
        aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null } }),
      },
    } as unknown as PrismaService;
    const service = new CashSessionsService(prisma, buildAudit());

    const result = await service.close("session-1", HOTEL_ID, 10_000, "user-1");
    expect(result.discrepancy).toBe(0);
  });
});
