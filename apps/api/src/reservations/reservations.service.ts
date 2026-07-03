import { ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { RESERVATION_STATUS, ROOM_STATUS } from "@erp-hotels/shared";
import type { CreateReservationDto } from "@erp-hotels/shared";
import { PrismaService } from "../prisma/prisma.service";
import { AuditService } from "../audit/audit.service";

@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(dto: CreateReservationDto, hotelId: string, actorUserId: string, organizationId: string) {
    const room = await this.prisma.room.findFirst({ where: { id: dto.roomId, hotelId } });
    if (!room) {
      throw new NotFoundException("Chambre introuvable dans cet etablissement");
    }

    await this.assertRoomAvailable(dto.roomId, dto.checkInDate, dto.checkOutDate);

    const guest = await this.findOrCreateGuest(dto, organizationId);

    const reservation = await this.prisma.reservation.create({
      data: {
        hotelId,
        roomId: dto.roomId,
        guestId: guest.id,
        status: RESERVATION_STATUS.CONFIRMED,
        checkInDate: dto.checkInDate,
        checkOutDate: dto.checkOutDate,
        adults: dto.adults,
        children: dto.children,
        notes: dto.notes,
        createdByUserId: actorUserId,
      },
    });

    await this.auditService.log({
      action: "reservation.created",
      entityType: "Reservation",
      entityId: reservation.id,
      hotelId,
      organizationId,
      userId: actorUserId,
    });

    return reservation;
  }

  async checkIn(reservationId: string, hotelId: string, actorUserId: string) {
    const reservation = await this.getScopedReservation(reservationId, hotelId);

    if (reservation.status !== RESERVATION_STATUS.CONFIRMED) {
      throw new ForbiddenException(
        `Impossible de faire le check-in depuis le statut ${reservation.status}`,
      );
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.reservation.update({
        where: { id: reservationId },
        data: { status: RESERVATION_STATUS.CHECKED_IN, actualCheckIn: new Date() },
      }),
      this.prisma.room.update({
        where: { id: reservation.roomId },
        data: { status: ROOM_STATUS.OCCUPIED },
      }),
    ]);

    await this.auditService.log({
      action: "reservation.checked_in",
      entityType: "Reservation",
      entityId: reservationId,
      hotelId,
      userId: actorUserId,
    });

    return updated;
  }

  async checkOut(reservationId: string, hotelId: string, actorUserId: string) {
    const reservation = await this.getScopedReservation(reservationId, hotelId);

    if (reservation.status !== RESERVATION_STATUS.CHECKED_IN) {
      throw new ForbiddenException(
        `Impossible de faire le check-out depuis le statut ${reservation.status}`,
      );
    }

    const [updated] = await this.prisma.$transaction([
      this.prisma.reservation.update({
        where: { id: reservationId },
        data: { status: RESERVATION_STATUS.CHECKED_OUT, actualCheckOut: new Date() },
      }),
      this.prisma.room.update({
        where: { id: reservation.roomId },
        data: { status: ROOM_STATUS.DIRTY },
      }),
      this.prisma.housekeepingTask.create({
        data: {
          hotelId,
          roomId: reservation.roomId,
          type: "CLEANING",
          status: "PENDING",
          notes: "Nettoyage post-depart",
        },
      }),
    ]);

    await this.auditService.log({
      action: "reservation.checked_out",
      entityType: "Reservation",
      entityId: reservationId,
      hotelId,
      userId: actorUserId,
    });

    return updated;
  }

  async cancel(reservationId: string, hotelId: string, actorUserId: string) {
    const reservation = await this.getScopedReservation(reservationId, hotelId);

    if (
      reservation.status !== RESERVATION_STATUS.PENDING &&
      reservation.status !== RESERVATION_STATUS.CONFIRMED
    ) {
      throw new ForbiddenException(
        `Impossible d'annuler une reservation au statut ${reservation.status}`,
      );
    }

    const updated = await this.prisma.reservation.update({
      where: { id: reservationId },
      data: { status: RESERVATION_STATUS.CANCELLED },
    });

    await this.auditService.log({
      action: "reservation.cancelled",
      entityType: "Reservation",
      entityId: reservationId,
      hotelId,
      userId: actorUserId,
    });

    return updated;
  }

  async listByHotel(hotelId: string) {
    return this.prisma.reservation.findMany({
      where: { hotelId },
      include: { guest: true, room: true },
      orderBy: { checkInDate: "desc" },
    });
  }

  async assertRoomAvailable(roomId: string, checkInDate: Date, checkOutDate: Date): Promise<void> {
    const overlapping = await this.prisma.reservation.findFirst({
      where: {
        roomId,
        status: { notIn: [RESERVATION_STATUS.CANCELLED, RESERVATION_STATUS.NO_SHOW] },
        checkInDate: { lt: checkOutDate },
        checkOutDate: { gt: checkInDate },
      },
    });

    if (overlapping) {
      throw new ConflictException("Chambre indisponible pour cette periode");
    }
  }

  private async getScopedReservation(reservationId: string, hotelId: string) {
    const reservation = await this.prisma.reservation.findFirst({
      where: { id: reservationId, hotelId },
    });
    if (!reservation) {
      throw new NotFoundException("Reservation introuvable");
    }
    return reservation;
  }

  private async findOrCreateGuest(dto: CreateReservationDto, organizationId: string) {
    if (dto.guest.phone) {
      const existing = await this.prisma.guest.findFirst({
        where: { organizationId, phone: dto.guest.phone },
      });
      if (existing) {
        return existing;
      }
    }

    return this.prisma.guest.create({
      data: {
        organizationId,
        firstName: dto.guest.firstName,
        lastName: dto.guest.lastName,
        phone: dto.guest.phone,
        email: dto.guest.email,
        idDocumentType: dto.guest.idDocumentType,
        idDocumentNumber: dto.guest.idDocumentNumber,
      },
    });
  }
}
