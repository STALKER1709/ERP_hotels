import { Module } from "@nestjs/common";
import { BullModule } from "@nestjs/bullmq";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { LicenseReminderProcessor } from "./license-reminder.processor";
import { LicenseReminderScheduler } from "./license-reminder.scheduler";
import { LicensingModule } from "../licensing/licensing.module";
import type { EnvConfig } from "../config/env.validation";
import { LICENSE_REMINDERS_QUEUE } from "./queue.constants";

/** Parse REDIS_URL sans instancier notre propre client ioredis (evite un
 * conflit de version de type avec l'ioredis embarque par bullmq). */
function parseRedisUrl(redisUrl: string) {
  const url = new URL(redisUrl);
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 6379,
    password: url.password || undefined,
    username: url.username || undefined,
    tls: url.protocol === "rediss:" ? {} : undefined,
    maxRetriesPerRequest: null as null,
  };
}

@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService<EnvConfig, true>) => ({
        connection: parseRedisUrl(configService.get("REDIS_URL", { infer: true })),
      }),
    }),
    BullModule.registerQueue({ name: LICENSE_REMINDERS_QUEUE }),
    LicensingModule,
  ],
  providers: [LicenseReminderProcessor, LicenseReminderScheduler],
  exports: [BullModule],
})
export class QueueModule {}
