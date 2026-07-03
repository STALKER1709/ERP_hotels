import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { INVOICE_LINE_CATEGORY, INVOICE_STATUS } from "@erp-hotels/shared";
import { InvoicesService } from "./invoices.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";

describe("InvoicesService", () => {
  const HOTEL_ID = "hotel-1";
  const INVOICE_ID = "invoice-1";

  function buildAudit(): AuditService {
    return { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  }

  it("reuses an already open folio for the same reservation instead of duplicating it", async () => {
    const createMock = jest.fn();
    const prisma = {
      invoice: {
        findFirst: jest.fn().mockResolvedValue({ id: INVOICE_ID, status: INVOICE_STATUS.OPEN }),
        create: createMock,
      },
    } as unknown as PrismaService;
    const service = new InvoicesService(prisma, buildAudit());

    const invoice = await service.openFolioForReservation("res-1", HOTEL_ID, "guest-1");

    expect(invoice.id).toBe(INVOICE_ID);
    expect(createMock).not.toHaveBeenCalled();
  });

  it("does not add a second room charge line when checkout logic is called twice (idempotent)", async () => {
    const createMock = jest.fn();
    const prisma = {
      invoiceLine: {
        findFirst: jest.fn().mockResolvedValue({ id: "line-1", category: INVOICE_LINE_CATEGORY.ROOM }),
        create: createMock,
      },
    } as unknown as PrismaService;
    const service = new InvoicesService(prisma, buildAudit());

    await service.ensureRoomChargeLine(INVOICE_ID, 2, "15000", "user-1");

    expect(createMock).not.toHaveBeenCalled();
  });

  it("adds the room charge line with quantity=nights and amount=nights*rate", async () => {
    const createMock = jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: "line-1", ...data }));
    const prisma = {
      invoiceLine: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: createMock,
      },
    } as unknown as PrismaService;
    const service = new InvoicesService(prisma, buildAudit());

    await service.ensureRoomChargeLine(INVOICE_ID, 3, "15000", "user-1");

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ quantity: 3, unitPrice: 15000, amount: 45000 }),
      }),
    );
  });

  it("rejects adding a manual line to a closed invoice", async () => {
    const prisma = {
      invoice: { findFirst: jest.fn().mockResolvedValue({ id: INVOICE_ID, status: INVOICE_STATUS.CLOSED }) },
    } as unknown as PrismaService;
    const service = new InvoicesService(prisma, buildAudit());

    await expect(
      service.addLine(
        INVOICE_ID,
        HOTEL_ID,
        { description: "Mini-bar", category: INVOICE_LINE_CATEGORY.SERVICE, quantity: 1, unitPrice: 2000 },
        "user-1",
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it("throws NotFoundException when the invoice does not belong to the hotel", async () => {
    const prisma = {
      invoice: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new InvoicesService(prisma, buildAudit());

    await expect(
      service.addLine(
        INVOICE_ID,
        HOTEL_ID,
        { description: "Mini-bar", category: INVOICE_LINE_CATEGORY.SERVICE, quantity: 1, unitPrice: 2000 },
        "user-1",
      ),
    ).rejects.toThrow(NotFoundException);
  });
});
