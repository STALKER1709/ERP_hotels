import { Module } from "@nestjs/common";
import { InvoicesService } from "./invoices.service";
import { PaymentsService } from "./payments.service";
import { CashSessionsService } from "./cash-sessions.service";
import { InvoicesController } from "./invoices.controller";
import { PaymentsController } from "./payments.controller";
import { CashSessionsController } from "./cash-sessions.controller";

@Module({
  controllers: [InvoicesController, PaymentsController, CashSessionsController],
  providers: [InvoicesService, PaymentsService, CashSessionsService],
  exports: [InvoicesService, PaymentsService, CashSessionsService],
})
export class BillingModule {}
