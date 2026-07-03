import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { CASH_SESSION_STATUS, INVOICE_STATUS, PAYMENT_METHOD } from "@erp-hotels/shared";
import { PaymentsService } from "./payments.service";
import type { InvoicesService } from "./invoices.service";
import type { PrismaService } from "../prisma/prisma.service";
import type { AuditService } from "../audit/audit.service";

describe("PaymentsService", () => {
  const HOTEL_ID = "hotel-1";
  const INVOICE_ID = "invoice-1";

  function buildInvoice(overrides: Record<string, unknown> = {}) {
    return {
      id: INVOICE_ID,
      hotelId: HOTEL_ID,
      status: INVOICE_STATUS.OPEN,
      currency: "XAF",
      lines: [{ amount: "30000" }],
      payments: [],
      ...overrides,
    };
  }

  function buildAudit(): AuditService {
    return { log: jest.fn().mockResolvedValue(undefined) } as unknown as AuditService;
  }

  function buildInvoicesService(): InvoicesService {
    return { closeIfSettled: jest.fn().mockResolvedValue(undefined) } as unknown as InvoicesService;
  }

  it("throws NotFoundException when the invoice does not belong to the hotel", async () => {
    const prisma = { invoice: { findFirst: jest.fn().mockResolvedValue(null) } } as unknown as PrismaService;
    const service = new PaymentsService(prisma, buildAudit(), buildInvoicesService());

    await expect(
      service.record(
        { invoiceId: INVOICE_ID, amount: 1000, method: PAYMENT_METHOD.CARD },
        HOTEL_ID,
        "user-1",
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it("rejects payment on an already closed invoice", async () => {
    const prisma = {
      invoice: { findFirst: jest.fn().mockResolvedValue(buildInvoice({ status: INVOICE_STATUS.CLOSED })) },
    } as unknown as PrismaService;
    const service = new PaymentsService(prisma, buildAudit(), buildInvoicesService());

    await expect(
      service.record(
        { invoiceId: INVOICE_ID, amount: 1000, method: PAYMENT_METHOD.CARD },
        HOTEL_ID,
        "user-1",
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it("rejects a payment amount greater than the remaining balance", async () => {
    const prisma = {
      invoice: { findFirst: jest.fn().mockResolvedValue(buildInvoice()) },
    } as unknown as PrismaService;
    const service = new PaymentsService(prisma, buildAudit(), buildInvoicesService());

    await expect(
      service.record(
        { invoiceId: INVOICE_ID, amount: 999_999, method: PAYMENT_METHOD.CARD },
        HOTEL_ID,
        "user-1",
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it("rejects a cash payment when no cash session is open", async () => {
    const prisma = {
      invoice: { findFirst: jest.fn().mockResolvedValue(buildInvoice()) },
      cashSession: { findFirst: jest.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const service = new PaymentsService(prisma, buildAudit(), buildInvoicesService());

    await expect(
      service.record(
        { invoiceId: INVOICE_ID, amount: 10_000, method: PAYMENT_METHOD.CASH },
        HOTEL_ID,
        "user-1",
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it("links a cash payment to the currently open cash session automatically", async () => {
    const createMock = jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: "payment-1", ...data }));
    const prisma = {
      invoice: { findFirst: jest.fn().mockResolvedValue(buildInvoice()) },
      cashSession: {
        findFirst: jest.fn().mockResolvedValue({ id: "session-1", status: CASH_SESSION_STATUS.OPEN }),
      },
      payment: { create: createMock },
    } as unknown as PrismaService;
    const invoicesService = buildInvoicesService();
    const service = new PaymentsService(prisma, buildAudit(), invoicesService);

    const payment = await service.record(
      { invoiceId: INVOICE_ID, amount: 10_000, method: PAYMENT_METHOD.CASH },
      HOTEL_ID,
      "user-1",
    );

    expect(payment).toMatchObject({ cashSessionId: "session-1", amount: 10_000 });
    expect(invoicesService.closeIfSettled).toHaveBeenCalledWith(INVOICE_ID);
  });

  it("closes the invoice once the balance reaches zero", async () => {
    const prisma = {
      invoice: {
        findFirst: jest.fn().mockResolvedValue(buildInvoice({ lines: [{ amount: "10000" }] })),
      },
      payment: {
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: "payment-1", ...data })),
      },
    } as unknown as PrismaService;
    const invoicesService = buildInvoicesService();
    const service = new PaymentsService(prisma, buildAudit(), invoicesService);

    await service.record(
      { invoiceId: INVOICE_ID, amount: 10_000, method: PAYMENT_METHOD.CARD },
      HOTEL_ID,
      "user-1",
    );

    expect(invoicesService.closeIfSettled).toHaveBeenCalledWith(INVOICE_ID);
  });
});
