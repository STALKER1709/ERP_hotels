import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import {
  createHotelSchema,
  onboardHotelSchema,
  Permission,
} from "@erp-hotels/shared";
import type { CreateHotelDto, OnboardHotelDto } from "@erp-hotels/shared";
import { HotelsService } from "./hotels.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { TenantGuard } from "../common/guards/tenant.guard";
import type { AuthenticatedUser } from "../auth/auth.types";

@Controller("hotels")
export class HotelsController {
  constructor(private readonly hotelsService: HotelsService) {}

  @RequirePermissions(Permission.LICENSE_MANAGE)
  @Post("onboard")
  onboard(
    @Body(new ZodValidationPipe(onboardHotelSchema)) dto: OnboardHotelDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelsService.onboard(dto, user.userId);
  }

  @RequirePermissions(Permission.HOTEL_CREATE)
  @Post()
  createAdditionalSite(
    @Body(new ZodValidationPipe(createHotelSchema)) dto: CreateHotelDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.hotelsService.createAdditionalSite(dto, user.organizationId, user.userId);
  }

  @RequirePermissions(Permission.HOTEL_READ)
  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.hotelsService.listByOrganization(user.organizationId);
  }

  @UseGuards(TenantGuard)
  @RequirePermissions(Permission.HOTEL_READ)
  @Get(":hotelId")
  findOne(@Param("hotelId") hotelId: string) {
    return this.hotelsService.findById(hotelId);
  }
}
