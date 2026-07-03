import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import {
  createMaintenanceTicketSchema,
  updateMaintenanceTicketSchema,
  Permission,
} from "@erp-hotels/shared";
import type { CreateMaintenanceTicketDto, UpdateMaintenanceTicketDto } from "@erp-hotels/shared";
import { MaintenanceService } from "./maintenance.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { TenantGuard } from "../common/guards/tenant.guard";
import type { AuthenticatedUser } from "../auth/auth.types";

@UseGuards(TenantGuard)
@Controller("hotels/:hotelId/maintenance-tickets")
export class MaintenanceController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @RequirePermissions(Permission.MAINTENANCE_READ)
  @Get()
  list(@Param("hotelId") hotelId: string) {
    return this.maintenanceService.listByHotel(hotelId);
  }

  @RequirePermissions(Permission.MAINTENANCE_CREATE)
  @Post()
  create(
    @Param("hotelId") hotelId: string,
    @Body(new ZodValidationPipe(createMaintenanceTicketSchema)) dto: CreateMaintenanceTicketDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.maintenanceService.create(dto, hotelId, user.userId);
  }

  @RequirePermissions(Permission.MAINTENANCE_UPDATE)
  @Patch(":ticketId/status")
  updateStatus(
    @Param("hotelId") hotelId: string,
    @Param("ticketId") ticketId: string,
    @Body(new ZodValidationPipe(updateMaintenanceTicketSchema)) dto: UpdateMaintenanceTicketDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.maintenanceService.updateStatus(
      ticketId,
      hotelId,
      dto.status,
      user.userId,
      dto.assignedToUserId,
    );
  }
}
