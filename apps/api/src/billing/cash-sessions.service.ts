import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { CASH_SESSION_STATUS, PAYMENT_METHOD } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class CashSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  /** Un seul tiroir-caisse ouvert a la fois par etablissement (simplification v1). */
  async open(hotelId: string, openingBalance: number, actorUserId: string) {
    const existing = await this.prisma.cashSession.findFirst({
      where: { hotelId, status: CASH_SESSION_STATUS.OPEN },
    });
    if (existing) {
      throw new ConflictException("Une session de caisse est deja ouverte pour cet etablissement");
    }

    const session = await this.prisma.cashSession.create({
      data: { hotelId, openedByUserId: actorUserId, openingBalance },
    });

    await this.auditService.log({
      action: "cash_session.opened",
      entityType: "CashSession",
      entityId: session.id,
      hotelId,
      userId: actorUserId,
      metadata: { openingBalance },
    });

    return session;
  }

  async getCurrentOpen(hotelId: string) {
    return this.prisma.cashSession.findFirst({
      where: { hotelId, status: CASH_SESSION_STATUS.OPEN },
    });
  }

  async close(cashSessionId: string, hotelId: string, closingBalance: number, actorUserId: string) {
    const session = await this.prisma.cashSession.findFirst({
      where: { id: cashSessionId, hotelId },
    });
    if (!session) {
      throw new NotFoundException("Session de caisse introuvable");
    }
    if (session.status !== CASH_SESSION_STATUS.OPEN) {
      throw new ForbiddenException("Cette session de caisse est deja cloturee");
    }

    const cashPayments = await this.prisma.payment.aggregate({
      where: { cashSessionId, method: PAYMENT_METHOD.CASH },
      _sum: { amount: true },
    });
    const totalCashIn = Number(cashPayments._sum.amount ?? 0);
    const expectedBalance = Number(session.openingBalance) + totalCashIn;
    const discrepancy = closingBalance - expectedBalance;

    const updated = await this.prisma.cashSession.update({
      where: { id: cashSessionId },
      data: {
        status: CASH_SESSION_STATUS.CLOSED,
        closedByUserId: actorUserId,
        closingBalance,
        expectedBalance,
        closedAt: new Date(),
      },
    });

    await this.auditService.log({
      action: "cash_session.closed",
      entityType: "CashSession",
      entityId: cashSessionId,
      hotelId,
      userId: actorUserId,
      metadata: { expectedBalance, closingBalance, discrepancy },
    });

    return { ...updated, discrepancy };
  }

  async listByHotel(hotelId: string) {
    return this.prisma.cashSession.findMany({
      where: { hotelId },
      orderBy: { openedAt: "desc" },
    });
  }
}
