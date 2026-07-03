import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { addInvoiceLineSchema, Permission } from "@erp-hotels/shared";
import type { AddInvoiceLineDto } from "@erp-hotels/shared";
import { InvoicesService } from "./invoices.service";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe";
import { RequirePermissions } from "../common/decorators/permissions.decorator";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { TenantGuard } from "../common/guards/tenant.guard";
import type { AuthenticatedUser } from "../auth/auth.types";

@UseGuards(TenantGuard)
@Controller("hotels/:hotelId/invoices")
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @RequirePermissions(Permission.INVOICE_READ)
  @Get()
  list(@Param("hotelId") hotelId: string) {
    return this.invoicesService.listByHotel(hotelId);
  }

  @RequirePermissions(Permission.INVOICE_READ)
  @Get(":invoiceId")
  findOne(@Param("hotelId") hotelId: string, @Param("invoiceId") invoiceId: string) {
    return this.invoicesService.getWithTotals(invoiceId, hotelId);
  }

  @RequirePermissions(Permission.INVOICE_CREATE)
  @Post(":invoiceId/lines")
  addLine(
    @Param("hotelId") hotelId: string,
    @Param("invoiceId") invoiceId: string,
    @Body(new ZodValidationPipe(addInvoiceLineSchema)) dto: AddInvoiceLineDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.invoicesService.addLine(invoiceId, hotelId, dto, user.userId);
  }
}
