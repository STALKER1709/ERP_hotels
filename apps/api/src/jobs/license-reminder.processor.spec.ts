import type { Job } from "bullmq";
import { LicenseReminderProcessor, CHECK_EXPIRING_LICENSES_JOB } from "./license-reminder.processor";
import type { LicensingService } from "../licensing/licensing.service";
import type { NotificationService } from "../notifications/notification.service";
import type { PrismaService } from "../prisma/prisma.service";

describe("LicenseReminderProcessor", () => {
  function buildJob(name: string): Job {
    return { name } as Job;
  }

  it("ignores jobs with an unrelated name", async () => {
    const licensingService = {
      findLicensesExpiringSoon: jest.fn(),
    } as unknown as LicensingService;
    const notificationService = { send: jest.fn() } as unknown as NotificationService;
    const prisma = { user: { findMany: jest.fn() } } as unknown as PrismaService;
    const processor = new LicenseReminderProcessor(licensingService, notificationService, prisma);

    await processor.process(buildJob("some-other-job"));

    expect(licensingService.findLicensesExpiringSoon).not.toHaveBeenCalled();
  });

  it("notifies every active HOTEL_ADMIN of an organization with an expiring license", async () => {
    const expiresAt = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const licensingService = {
      findLicensesExpiringSoon: jest.fn().mockResolvedValue([
        {
          id: "license-1",
          organizationId: "org-1",
          expiresAt,
          organization: { name: "Hotel Douala Palace" },
          plan: { code: "PRO" },
        },
      ]),
      markReminderSent: jest.fn().mockResolvedValue(undefined),
    } as unknown as LicensingService;
    const notificationService = { send: jest.fn().mockResolvedValue(undefined) } as unknown as NotificationService;
    const prisma = {
      user: {
        findMany: jest.fn().mockResolvedValue([
          { id: "admin-1" },
          { id: "admin-2" },
        ]),
      },
    } as unknown as PrismaService;
    const processor = new LicenseReminderProcessor(licensingService, notificationService, prisma);

    await processor.process(buildJob(CHECK_EXPIRING_LICENSES_JOB));

    expect(notificationService.send).toHaveBeenCalledTimes(2);
    expect(notificationService.send).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "admin-1", channel: "EMAIL" }),
    );
    expect(licensingService.markReminderSent).toHaveBeenCalledWith("license-1");
  });

  it("still marks the license as reminded even when the organization has no HOTEL_ADMIN", async () => {
    const licensingService = {
      findLicensesExpiringSoon: jest.fn().mockResolvedValue([
        {
          id: "license-1",
          organizationId: "org-1",
          expiresAt: new Date(Date.now() + 86_400_000),
          organization: { name: "Hotel X" },
          plan: { code: "ESSENTIEL" },
        },
      ]),
      markReminderSent: jest.fn().mockResolvedValue(undefined),
    } as unknown as LicensingService;
    const notificationService = { send: jest.fn() } as unknown as NotificationService;
    const prisma = { user: { findMany: jest.fn().mockResolvedValue([]) } } as unknown as PrismaService;
    const processor = new LicenseReminderProcessor(licensingService, notificationService, prisma);

    await processor.process(buildJob(CHECK_EXPIRING_LICENSES_JOB));

    expect(notificationService.send).not.toHaveBeenCalled();
    expect(licensingService.markReminderSent).toHaveBeenCalledWith("license-1");
  });
});
