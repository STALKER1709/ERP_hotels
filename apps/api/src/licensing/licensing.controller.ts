import { Body, Controller, Param, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import {
  activateLicenseSchema,
  generateLicenseSchema,
  renewLicenseSchema,
  Permission,
} from "@erp-hotels/shared";
import type {
  ActivateLicenseDto,
  GenerateLicenseDto,
  RenewLicenseDto,
} from "@erp-hotels/shared";
import { LicensingService } from "./licensing.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { LicenseValidationResult } from "./licensing.types";

@Controller("licensing")
export class LicensingController {
  constructor(private readonly licensingService: LicensingService) {}

  @RequirePermissions(Permission.LICENSE_MANAGE)
  @Post("licenses")
  generateLicense(
    @Body(new ZodValidationPipe(generateLicenseSchema)) dto: GenerateLicenseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.licensingService.generateLicense(dto, user.userId);
  }

  @RequirePermissions(Permission.LICENSE_ACTIVATE)
  @Post("activate")
  activateLicense(
    @Body(new ZodValidationPipe(activateLicenseSchema)) dto: ActivateLicenseDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ): Promise<LicenseValidationResult> {
    return this.licensingService.activateLicense(dto, user.userId, { ipAddress: req.ip });
  }

  @RequirePermissions(Permission.LICENSE_READ)
  @Post("revalidate/:hotelId")
  revalidate(@Param("hotelId") hotelId: string): Promise<LicenseValidationResult> {
    return this.licensingService.revalidate(hotelId);
  }

  @RequirePermissions(Permission.LICENSE_MANAGE)
  @Post(":id/suspend")
  suspend(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.licensingService.suspendLicense(id, user.userId);
  }

  @RequirePermissions(Permission.LICENSE_MANAGE)
  @Post(":id/revoke")
  revoke(@Param("id") id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.licensingService.revokeLicense(id, user.userId);
  }

  @RequirePermissions(Permission.LICENSE_MANAGE)
  @Post(":id/renew")
  renew(
    @Param("id") id: string,
    @Body(new ZodValidationPipe(renewLicenseSchema)) dto: RenewLicenseDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.licensingService.renewLicense(id, dto.expiresAt, user.userId);
  }
}
