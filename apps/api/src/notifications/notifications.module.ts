import { Global, Module } from "@nestjs/common";
import { NotificationService } from "./notification.service";
import { NotificationsController } from "./notifications.controller";
import { ConsoleEmailProvider } from "./providers/console-email.provider";
import { ConsoleSmsProvider } from "./providers/console-sms.provider";

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationService, ConsoleEmailProvider, ConsoleSmsProvider],
  exports: [NotificationService],
})
export class NotificationsModule {}
