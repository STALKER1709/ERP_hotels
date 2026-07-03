import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import {
  createHousekeepingTaskSchema,
  updateHousekeepingStatusSchema,
  Permission,
} from "@erp-hotels/shared";
import type { CreateHousekeepingTaskDto, UpdateHousekeepingStatusDto } from "@erp-hotels/shared";
import { HousekeepingService } from "./housekeeping.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { TenantGuard } from "../common/guards/tenant.guard";
import type { AuthenticatedUser } from "../auth/auth.types";

@UseGuards(TenantGuard)
@Controller("hotels/:hotelId/housekeeping-tasks")
export class HousekeepingController {
  constructor(private readonly housekeepingService: HousekeepingService) {}

  @RequirePermissions(Permission.HOUSEKEEPING_READ)
  @Get()
  list(@Param("hotelId") hotelId: string) {
    return this.housekeepingService.listByHotel(hotelId);
  }

  @RequirePermissions(Permission.HOUSEKEEPING_UPDATE)
  @Post()
  create(
    @Param("hotelId") hotelId: string,
    @Body(new ZodValidationPipe(createHousekeepingTaskSchema)) dto: CreateHousekeepingTaskDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.housekeepingService.create(dto, hotelId, user.userId);
  }

  @RequirePermissions(Permission.HOUSEKEEPING_UPDATE)
  @Patch(":taskId/status")
  updateStatus(
    @Param("hotelId") hotelId: string,
    @Param("taskId") taskId: string,
    @Body(new ZodValidationPipe(updateHousekeepingStatusSchema)) dto: UpdateHousekeepingStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.housekeepingService.updateStatus(
      taskId,
      hotelId,
      dto.status,
      user.userId,
      dto.assignedToUserId,
    );
  }
}
