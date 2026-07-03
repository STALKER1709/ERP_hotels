import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common";
import { Permission } from "@erp-hotels/shared";
import { ReportingService } from "./reporting.service";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { TenantGuard } from "../common/guards/tenant.guard";

@UseGuards(TenantGuard)
@Controller("hotels/:hotelId/reports")
export class ReportingController {
  constructor(private readonly reportingService: ReportingService) {}

  @RequirePermissions(Permission.REPORT_READ)
  @Get("daily")
  getDaily(@Param("hotelId") hotelId: string, @Query("date") date?: string) {
    const targetDate = date ? new Date(date) : new Date();
    return this.reportingService.getDailyReport(hotelId, targetDate);
  }
}
