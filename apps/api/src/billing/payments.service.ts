import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { CASH_SESSION_STATUS, INVOICE_STATUS, PAYMENT_METHOD } from "@erp-hotels/shared";
import type { RecordPaymentDto } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { InvoicesService } from "./invoices.service";

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly invoicesService: InvoicesService,
  ) {}

  async record(dto: RecordPaymentDto, hotelId: string, actorUserId: string) {
    const invoice = await this.prisma.invoice.findFirst({
      where: { id: dto.invoiceId, hotelId },
      include: { lines: true, payments: true },
    });
    if (!invoice) {
      throw new NotFoundException("Facture introuvable");
    }
    if (invoice.status !== INVOICE_STATUS.OPEN) {
      throw new ForbiddenException("Cette facture est cloturee");
    }

    const totalDue = invoice.lines.reduce((sum, line) => sum + Number(line.amount), 0);
    const totalPaid = invoice.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const balance = totalDue - totalPaid;

    if (dto.amount > balance) {
      throw new BadRequestException(
        `Le montant depasse le solde restant du (${balance} ${invoice.currency})`,
      );
    }

    const cashSessionId = await this.resolveCashSessionId(dto, hotelId);

    const payment = await this.prisma.payment.create({
      data: {
        hotelId,
        invoiceId: dto.invoiceId,
        cashSessionId,
        amount: dto.amount,
        method: dto.method,
        reference: dto.reference,
        receivedByUserId: actorUserId,
      },
    });

    await this.auditService.log({
      action: "payment.recorded",
      entityType: "Payment",
      entityId: payment.id,
      hotelId,
      userId: actorUserId,
      metadata: { invoiceId: dto.invoiceId, amount: dto.amount, method: dto.method },
    });

    await this.invoicesService.closeIfSettled(dto.invoiceId);

    return payment;
  }

  private async resolveCashSessionId(
    dto: RecordPaymentDto,
    hotelId: string,
  ): Promise<string | undefined> {
    if (dto.method !== PAYMENT_METHOD.CASH) {
      return undefined;
    }

    if (dto.cashSessionId) {
      const session = await this.prisma.cashSession.findFirst({
        where: { id: dto.cashSessionId, hotelId, status: CASH_SESSION_STATUS.OPEN },
      });
      if (!session) {
        throw new ForbiddenException("Session de caisse invalide ou cloturee");
      }
      return session.id;
    }

    const openSession = await this.prisma.cashSession.findFirst({
      where: { hotelId, status: CASH_SESSION_STATUS.OPEN },
    });
    if (!openSession) {
      throw new ForbiddenException("Aucune session de caisse ouverte : impossible d'encaisser en especes");
    }
    return openSession.id;
  }
}
