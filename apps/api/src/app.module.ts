import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { validateEnv } from "./config/env.validation";
import { PrismaModule } from "./prisma/prisma.module";
import { AuditModule } from "./audit/audit.module";
import { SecurityModule } from "./security/security.module";
import { AuthModule } from "./auth/auth.module";
import { LicensingModule } from "./licensing/licensing.module";
import { HotelsModule } from "./hotels/hotels.module";
import { RoomsModule } from "./rooms/rooms.module";
import { ReservationsModule } from "./reservations/reservations.module";
import { BillingModule } from "./billing/billing.module";
import { HousekeepingModule } from "./housekeeping/housekeeping.module";
import { MaintenanceModule } from "./maintenance/maintenance.module";
import { ReportingModule } from "./reporting/reporting.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { QueueModule } from "./jobs/queue.module";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { PermissionsGuard } from "./common/guards/permissions.guard";
import { HealthController } from "./health.controller";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 100 }],
    }),
    PrismaModule,
    AuditModule,
    SecurityModule,
    NotificationsModule,
    AuthModule,
    LicensingModule,
    HotelsModule,
    RoomsModule,
    ReservationsModule,
    BillingModule,
    HousekeepingModule,
    MaintenanceModule,
    ReportingModule,
    QueueModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
