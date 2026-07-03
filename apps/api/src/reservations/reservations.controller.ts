import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { createReservationSchema, Permission } from "@erp-hotels/shared";
import type { CreateReservationDto } from "@erp-hotels/shared";
import { ReservationsService } from "./reservations.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { TenantGuard } from "../common/guards/tenant.guard";
import type { AuthenticatedUser } from "../auth/auth.types";

@UseGuards(TenantGuard)
@Controller("hotels/:hotelId/reservations")
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @RequirePermissions(Permission.RESERVATION_CREATE)
  @Post()
  create(
    @Param("hotelId") hotelId: string,
    @Body(new ZodValidationPipe(createReservationSchema)) dto: CreateReservationDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reservationsService.create(
      { ...dto, hotelId },
      hotelId,
      user.userId,
      user.organizationId,
    );
  }

  @RequirePermissions(Permission.RESERVATION_READ)
  @Get()
  list(@Param("hotelId") hotelId: string) {
    return this.reservationsService.listByHotel(hotelId);
  }

  @RequirePermissions(Permission.RESERVATION_CHECKIN)
  @Post(":reservationId/check-in")
  checkIn(
    @Param("hotelId") hotelId: string,
    @Param("reservationId") reservationId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reservationsService.checkIn(reservationId, hotelId, user.userId);
  }

  @RequirePermissions(Permission.RESERVATION_CHECKOUT)
  @Post(":reservationId/check-out")
  checkOut(
    @Param("hotelId") hotelId: string,
    @Param("reservationId") reservationId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reservationsService.checkOut(reservationId, hotelId, user.userId);
  }

  @RequirePermissions(Permission.RESERVATION_CANCEL)
  @Post(":reservationId/cancel")
  cancel(
    @Param("hotelId") hotelId: string,
    @Param("reservationId") reservationId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reservationsService.cancel(reservationId, hotelId, user.userId);
  }
}
