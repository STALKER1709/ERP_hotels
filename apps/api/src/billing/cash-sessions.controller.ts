import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { closeCashSessionSchema, openCashSessionSchema, Permission } from "@erp-hotels/shared";
import type { CloseCashSessionDto, OpenCashSessionDto } from "@erp-hotels/shared";
import { CashSessionsService } from "./cash-sessions.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { TenantGuard } from "../common/guards/tenant.guard";
import type { AuthenticatedUser } from "../auth/auth.types";

@UseGuards(TenantGuard)
@Controller("hotels/:hotelId/cash-sessions")
export class CashSessionsController {
  constructor(private readonly cashSessionsService: CashSessionsService) {}

  @RequirePermissions(Permission.CASH_SESSION_OPEN)
  @Get()
  list(@Param("hotelId") hotelId: string) {
    return this.cashSessionsService.listByHotel(hotelId);
  }

  @RequirePermissions(Permission.CASH_SESSION_OPEN)
  @Get("current")
  getCurrent(@Param("hotelId") hotelId: string) {
    return this.cashSessionsService.getCurrentOpen(hotelId);
  }

  @RequirePermissions(Permission.CASH_SESSION_OPEN)
  @Post()
  open(
    @Param("hotelId") hotelId: string,
    @Body(new ZodValidationPipe(openCashSessionSchema)) dto: OpenCashSessionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cashSessionsService.open(hotelId, dto.openingBalance, user.userId);
  }

  @RequirePermissions(Permission.CASH_SESSION_CLOSE)
  @Post(":cashSessionId/close")
  close(
    @Param("hotelId") hotelId: string,
    @Param("cashSessionId") cashSessionId: string,
    @Body(new ZodValidationPipe(closeCashSessionSchema)) dto: CloseCashSessionDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.cashSessionsService.close(cashSessionId, hotelId, dto.closingBalance, user.userId);
  }
}
