import { Injectable } from "@nestjs/common";
import { RESERVATION_STATUS } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";

function startOfDay(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start;
}

function endOfDay(date: Date): Date {
  const end = new Date(date);
  end.setHours(23, 59, 59, 999);
  return end;
}

@Injectable()
export class ReportingService {
  constructor(private readonly prisma: PrismaService) {}

  /** Taux d'occupation d'une date donnee, calcule a partir des reservations (pas du statut "live" des chambres). */
  async getOccupancy(hotelId: string, date: Date) {
    const dayStart = startOfDay(date);
    const dayEnd = endOfDay(date);

    const totalRooms = await this.prisma.room.count({ where: { hotelId } });

    const occupiedRoomIds = await this.prisma.reservation.findMany({
      where: {
        hotelId,
        status: { in: [RESERVATION_STATUS.CHECKED_IN, RESERVATION_STATUS.CHECKED_OUT] },
        checkInDate: { lte: dayEnd },
        checkOutDate: { gt: dayStart },
      },
      distinct: ["roomId"],
      select: { roomId: true },
    });

    const occupiedRooms = occupiedRoomIds.length;
    return {
      date: dayStart.toISOString().slice(0, 10),
      totalRooms,
      occupiedRooms,
      occupancyRate: totalRooms > 0 ? occupiedRooms / totalRooms : 0,
    };
  }

  /** Revenus factures (accrual) groupes par categorie sur une periode. */
  async getRevenueByCategory(hotelId: string, from: Date, to: Date) {
    const lines = await this.prisma.invoiceLine.groupBy({
      by: ["category"],
      where: {
        invoice: { hotelId },
        createdAt: { gte: startOfDay(from), lte: endOfDay(to) },
      },
      _sum: { amount: true },
    });

    return lines.map((line) => ({
      category: line.category,
      total: Number(line._sum.amount ?? 0),
    }));
  }

  /** Encaissements reels (cash-basis) du jour, par mode de paiement. */
  async getDailyCollections(hotelId: string, date: Date) {
    const payments = await this.prisma.payment.groupBy({
      by: ["method"],
      where: { hotelId, createdAt: { gte: startOfDay(date), lte: endOfDay(date) } },
      _sum: { amount: true },
    });

    return payments.map((payment) => ({
      method: payment.method,
      total: Number(payment._sum.amount ?? 0),
    }));
  }

  async getDailyReport(hotelId: string, date: Date) {
    const [occupancy, revenueByCategory, collections] = await Promise.all([
      this.getOccupancy(hotelId, date),
      this.getRevenueByCategory(hotelId, date, date),
      this.getDailyCollections(hotelId, date),
    ]);

    return { occupancy, revenueByCategory, collections };
  }
}
