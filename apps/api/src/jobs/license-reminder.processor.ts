import { Processor, WorkerHost } from "@nestjs/bullmq";
import { Logger } from "@nestjs/common";
import type { Job } from "bullmq";
import { RoleName } from "@erp-hotels/shared";
import { LicensingService } from "../licensing/licensing.service";
import { NotificationService } from "../notifications/notification.service";
import { NotificationChannel } from "../notifications/notification.types";
import { PrismaService } from "../prisma/prisma.service";
import { LICENSE_REMINDERS_QUEUE } from "./queue.constants";

export const CHECK_EXPIRING_LICENSES_JOB = "check-expiring-licenses";
export const LICENSE_REMINDER_HORIZON_DAYS = 15;

@Processor(LICENSE_REMINDERS_QUEUE)
export class LicenseReminderProcessor extends WorkerHost {
  private readonly logger = new Logger(LicenseReminderProcessor.name);

  constructor(
    private readonly licensingService: LicensingService,
    private readonly notificationService: NotificationService,
    private readonly prisma: PrismaService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    if (job.name !== CHECK_EXPIRING_LICENSES_JOB) {
      return;
    }

    const expiringLicenses = await this.licensingService.findLicensesExpiringSoon(
      LICENSE_REMINDER_HORIZON_DAYS,
    );

    for (const license of expiringLicenses) {
      const admins = await this.prisma.user.findMany({
        where: {
          organizationId: license.organizationId,
          isActive: true,
          role: { name: RoleName.HOTEL_ADMIN },
        },
      });

      const daysLeft = Math.ceil(
        (license.expiresAt.getTime() - Date.now()) / (24 * 60 * 60 * 1000),
      );

      for (const admin of admins) {
        await this.notificationService.send({
          userId: admin.id,
          channel: NotificationChannel.EMAIL,
          title: "Votre licence arrive a expiration",
          body: `Le forfait ${license.plan.code} de ${license.organization.name} expire dans ${daysLeft} jour(s). Contactez votre administrateur pour le renouveler.`,
        });
      }

      await this.licensingService.markReminderSent(license.id);
      this.logger.log(`Relance envoyee pour la licence ${license.id} (${daysLeft}j restants)`);
    }
  }
}
