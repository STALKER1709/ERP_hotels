import { Injectable, Logger } from "@nestjs/common";
import { NotificationChannel } from "../notification.types";
import type { NotificationProvider, NotificationRequest } from "../notification.types";

/**
 * Fournisseur par defaut : journalise l'envoi au lieu d'appeler un vrai SMTP.
 * En production, remplacer par un provider implementant la meme interface
 * (ex: SES, SendGrid) branche via SMTP_* dans EnvConfig.
 */
@Injectable()
export class ConsoleEmailProvider implements NotificationProvider {
  readonly channel = NotificationChannel.EMAIL;
  private readonly logger = new Logger("EmailNotification");

  async dispatch(request: NotificationRequest): Promise<void> {
    this.logger.log(`[EMAIL -> user:${request.userId}] ${request.title}: ${request.body}`);
  }
}
