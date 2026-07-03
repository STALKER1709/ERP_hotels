/**
 * Forfaits commerciaux et limites associees.
 * Ces valeurs sont les limites PAR DEFAUT d'un plan ; une licence peut les
 * surcharger individuellement (ex: negociation commerciale specifique).
 */
export const PlanCode = {
  ESSENTIEL: "ESSENTIEL",
  PRO: "PRO",
  ENTERPRISE: "ENTERPRISE",
} as const;

export type PlanCode = (typeof PlanCode)[keyof typeof PlanCode];

export const ModuleKey = {
  RESERVATIONS: "RESERVATIONS",
  BILLING: "BILLING",
  HOUSEKEEPING: "HOUSEKEEPING",
  MAINTENANCE: "MAINTENANCE",
  REPORTING: "REPORTING",
  MULTI_SITE: "MULTI_SITE",
  RESTAURANT_POS: "RESTAURANT_POS",
  CHANNEL_MANAGER: "CHANNEL_MANAGER",
  CRM: "CRM",
} as const;

export type ModuleKey = (typeof ModuleKey)[keyof typeof ModuleKey];

export interface PlanLimits {
  maxSites: number;
  maxRooms: number;
  maxUsers: number;
  maxDevicesPerSite: number;
  modules: ModuleKey[];
}

export const PLAN_DEFAULT_LIMITS: Record<PlanCode, PlanLimits> = {
  ESSENTIEL: {
    maxSites: 1,
    maxRooms: 30,
    maxUsers: 5,
    maxDevicesPerSite: 2,
    modules: [ModuleKey.RESERVATIONS, ModuleKey.BILLING, ModuleKey.HOUSEKEEPING],
  },
  PRO: {
    maxSites: 1,
    maxRooms: 120,
    maxUsers: 20,
    maxDevicesPerSite: 5,
    modules: [
      ModuleKey.RESERVATIONS,
      ModuleKey.BILLING,
      ModuleKey.HOUSEKEEPING,
      ModuleKey.MAINTENANCE,
      ModuleKey.REPORTING,
    ],
  },
  ENTERPRISE: {
    maxSites: 20,
    maxRooms: 5000,
    maxUsers: 500,
    maxDevicesPerSite: 20,
    modules: [
      ModuleKey.RESERVATIONS,
      ModuleKey.BILLING,
      ModuleKey.HOUSEKEEPING,
      ModuleKey.MAINTENANCE,
      ModuleKey.REPORTING,
      ModuleKey.MULTI_SITE,
      ModuleKey.RESTAURANT_POS,
      ModuleKey.CHANNEL_MANAGER,
      ModuleKey.CRM,
    ],
  },
};

/** Duree de la periode de grace pendant laquelle l'application continue de
 * fonctionner hors-ligne sur la base du dernier etat de licence connu. */
export const LICENSE_OFFLINE_GRACE_PERIOD_HOURS = 72;

/** Duree de validite du "grace token" delivre par le serveur apres validation. */
export const LICENSE_GRACE_TOKEN_TTL_HOURS = 24;
