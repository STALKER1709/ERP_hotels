import { Body, Controller, Param, Post, UseGuards } from "@nestjs/common";
import { recordPaymentSchema, Permission } from "@erp-hotels/shared";
import type { RecordPaymentDto } from "@erp-hotels/shared";
import { PaymentsService } from "./payments.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { TenantGuard } from "../common/guards/tenant.guard";
import type { AuthenticatedUser } from "../auth/auth.types";

@UseGuards(TenantGuard)
@Controller("hotels/:hotelId/payments")
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @RequirePermissions(Permission.PAYMENT_CREATE)
  @Post()
  record(
    @Param("hotelId") hotelId: string,
    @Body(new ZodValidationPipe(recordPaymentSchema)) dto: RecordPaymentDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.paymentsService.record(dto, hotelId, user.userId);
  }
}
