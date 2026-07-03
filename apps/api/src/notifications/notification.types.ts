export const NotificationChannel = {
  IN_APP: "IN_APP",
  EMAIL: "EMAIL",
  SMS: "SMS",
} as const;
export type NotificationChannel = (typeof NotificationChannel)[keyof typeof NotificationChannel];

export interface NotificationRequest {
  userId: string;
  channel: NotificationChannel;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
}

/**
 * Point d'extension pour brancher un vrai fournisseur (SMTP, Orange/MTN SMS
 * gateway...). En l'absence de credentials fournisseur, seule la console est
 * implementee ; le contrat reste stable pour l'integration future.
 */
export interface NotificationProvider {
  readonly channel: NotificationChannel;
  dispatch(request: NotificationRequest): Promise<void>;
}
