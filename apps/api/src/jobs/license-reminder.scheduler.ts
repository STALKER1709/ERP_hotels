import { InjectQueue } from "@nestjs/bullmq";
import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import type { Queue } from "bullmq";
import { CHECK_EXPIRING_LICENSES_JOB } from "./license-reminder.processor";
import { LICENSE_REMINDERS_QUEUE } from "./queue.constants";

/** Enregistre le job recurrent de relance de licence au demarrage de l'application. */
@Injectable()
export class LicenseReminderScheduler implements OnModuleInit {
  private readonly logger = new Logger(LicenseReminderScheduler.name);

  constructor(@InjectQueue(LICENSE_REMINDERS_QUEUE) private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.add(
      CHECK_EXPIRING_LICENSES_JOB,
      {},
      {
        repeat: { pattern: "0 7 * * *" }, // tous les jours a 7h
        jobId: CHECK_EXPIRING_LICENSES_JOB,
        removeOnComplete: true,
        removeOnFail: true,
      },
    );
    this.logger.log("Job de relance de licence planifie (quotidien, 7h)");
  }
}
