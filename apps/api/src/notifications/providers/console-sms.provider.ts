import { Injectable, Logger } from "@nestjs/common";
import { NotificationChannel } from "../notification.types";
import type { NotificationProvider, NotificationRequest } from "../notification.types";

/**
 * Fournisseur par defaut : journalise l'envoi au lieu d'appeler une vraie
 * passerelle SMS/WhatsApp. En production, brancher Orange/MTN ou un
 * agregateur (ex: Twilio) via des credentials dedies.
 */
@Injectable()
export class ConsoleSmsProvider implements NotificationProvider {
  readonly channel = NotificationChannel.SMS;
  private readonly logger = new Logger("SmsNotification");

  async dispatch(request: NotificationRequest): Promise<void> {
    this.logger.log(`[SMS -> user:${request.userId}] ${request.body}`);
  }
}
