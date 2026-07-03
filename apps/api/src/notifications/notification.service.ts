import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationChannel } from "./notification.types";
import type { NotificationProvider, NotificationRequest } from "./notification.types";
import { ConsoleEmailProvider } from "./providers/console-email.provider";
import { ConsoleSmsProvider } from "./providers/console-sms.provider";

@Injectable()
export class NotificationService {
  private readonly providers: Map<NotificationChannel, NotificationProvider>;

  constructor(
    private readonly prisma: PrismaService,
    emailProvider: ConsoleEmailProvider,
    smsProvider: ConsoleSmsProvider,
  ) {
    this.providers = new Map<NotificationChannel, NotificationProvider>([
      [emailProvider.channel, emailProvider],
      [smsProvider.channel, smsProvider],
    ]);
  }

  /**
   * Persiste toujours la notification (visible dans la cloche in-app), et
   * delegue en plus au fournisseur externe si un canal EMAIL/SMS est demande.
   */
  async send(request: NotificationRequest): Promise<void> {
    await this.prisma.notification.create({
      data: {
        userId: request.userId,
        channel: request.channel,
        title: request.title,
        body: request.body,
        metadata: request.metadata as never,
      },
    });

    if (request.channel === NotificationChannel.IN_APP) {
      return;
    }

    const provider = this.providers.get(request.channel);
    if (provider) {
      await provider.dispatch(request);
    }
  }

  async listForUser(userId: string) {
    return this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  }

  async markRead(notificationId: string, userId: string): Promise<void> {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!notification) {
      throw new NotFoundException("Notification introuvable");
    }
    await this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }
}
