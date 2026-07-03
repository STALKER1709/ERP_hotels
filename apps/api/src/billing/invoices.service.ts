import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { INVOICE_LINE_CATEGORY, INVOICE_STATUS } from "@erp-hotels/shared";
import type { AddInvoiceLineDto } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /** Ouvre (ou reutilise) le folio d'une reservation, typiquement au check-in. */
  async openFolioForReservation(reservationId: string, hotelId: string, guestId: string) {
    const existing = await this.prisma.invoice.findFirst({
      where: { reservationId, status: INVOICE_STATUS.OPEN },
    });
    if (existing) {
      return existing;
    }

    return this.prisma.invoice.create({
      data: { hotelId, reservationId, guestId, status: INVOICE_STATUS.OPEN },
    });
  }

  /** Ajoute automatiquement la charge de sejour au check-out (idempotent). */
  async ensureRoomChargeLine(
    invoiceId: string,
    nights: number,
    baseRate: string | number | { toString(): string },
    actorUserId: string,
  ): Promise<void> {
    const alreadyCharged = await this.prisma.invoiceLine.findFirst({
      where: { invoiceId, category: INVOICE_LINE_CATEGORY.ROOM },
    });
    if (alreadyCharged) {
      return;
    }

    const rate = Number(baseRate);
    await this.prisma.invoiceLine.create({
      data: {
        invoiceId,
        description: `Sejour (${nights} nuit${nights > 1 ? "s" : ""})`,
        category: INVOICE_LINE_CATEGORY.ROOM,
        quantity: nights,
        unitPrice: rate,
        amount: rate * nights,
      },
    });

    await this.auditService.log({
      action: "invoice.room_charge_added",
      entityType: "Invoice",
      entityId: invoiceId,
      userId: actorUserId,
      metadata: { nights, rate },
    });
  }

  async addLine(invoiceId: string, hotelId: string, dto: AddInvoiceLineDto, actorUserId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, hotelId },
    });
    if (!invoice) {
      throw new NotFoundException("Facture introuvable");
    }
    if (invoice.status !== INVOICE_STATUS.OPEN) {
      throw new ForbiddenException("Cette facture est cloturee");
    }

    const amount = dto.quantity * dto.unitPrice;
    const line = await this.prisma.invoiceLine.create({
      data: {
        invoiceId,
        description: dto.description,
        category: dto.category,
        quantity: dto.quantity,
        unitPrice: dto.unitPrice,
        amount,
      },
    });

    await this.auditService.log({
      action: "invoice.line_added",
      entityType: "Invoice",
      entityId: invoiceId,
      hotelId,
      userId: actorUserId,
      metadata: { description: dto.description, amount },
    });

    return line;
  }

  async getWithTotals(invoiceId: string, hotelId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: invoiceId, hotelId },
      include: { lines: true, payments: true, guest: true },
    });
    if (!invoice) {
      throw new NotFoundException("Facture introuvable");
    }

    const totalDue = invoice.lines.reduce((sum, line) => sum + Number(line.amount), 0);
    const totalPaid = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);

    return { ...invoice, totalDue, totalPaid, balance: totalDue - totalPaid };
  }

  async listByHotel(hotelId: string) {
    const invoices = await this.prisma.invoice.findMany({
      where: { hotelId },
      include: { lines: true, payments: true, guest: true },
      orderBy: { createdAt: "desc" },
    });

    return invoices.map((invoice) => {
      const totalDue = invoice.lines.reduce((sum, line) => sum + Number(line.amount), 0);
      const totalPaid = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
      return { ...invoice, totalDue, totalPaid, balance: totalDue - totalPaid };
    });
  }

  async closeIfSettled(invoiceId: string): Promise<void> {
    const invoice = await this.prisma.invoice.findUniqueOrThrow({
      where: { id: invoiceId },
      include: { lines: true, payments: true },
    });

    const totalDue = invoice.lines.reduce((sum, line) => sum + Number(line.amount), 0);
    const totalPaid = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);

    if (totalPaid >= totalDue && invoice.status === INVOICE_STATUS.OPEN) {
      await this.prisma.invoice.update({
        where: { id: invoiceId },
        data: { status: INVOICE_STATUS.CLOSED, closedAt: new Date() },
      });
    }
  }
}
