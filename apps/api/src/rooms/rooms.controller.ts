import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { createRoomSchema, updateRoomStatusSchema, Permission } from "@erp-hotels/shared";
import type { CreateRoomDto, UpdateRoomStatusDto } from "@erp-hotels/shared";
import { RoomsService } from "./rooms.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { TenantGuard } from "../common/guards/tenant.guard";
import type { AuthenticatedUser } from "../auth/auth.types";

@UseGuards(TenantGuard)
@Controller("hotels/:hotelId/rooms")
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @RequirePermissions(Permission.ROOM_CREATE)
  @Post()
  create(
    @Param("hotelId") hotelId: string,
    @Body(new ZodValidationPipe(createRoomSchema)) dto: CreateRoomDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.roomsService.create({ ...dto, hotelId }, user.userId);
  }

  @RequirePermissions(Permission.ROOM_READ)
  @Get()
  list(@Param("hotelId") hotelId: string) {
    return this.roomsService.listByHotel(hotelId);
  }

  @RequirePermissions(Permission.ROOM_UPDATE)
  @Patch(":roomId/status")
  updateStatus(
    @Param("hotelId") hotelId: string,
    @Param("roomId") roomId: string,
    @Body(new ZodValidationPipe(updateRoomStatusSchema)) dto: UpdateRoomStatusDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.roomsService.updateStatus(roomId, hotelId, dto.status, user.userId);
  }
}
