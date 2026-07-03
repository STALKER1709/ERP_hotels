export const RESERVATION_STATUS = {
  PENDING: "PENDING",
  CONFIRMED: "CONFIRMED",
  CHECKED_IN: "CHECKED_IN",
  CHECKED_OUT: "CHECKED_OUT",
  CANCELLED: "CANCELLED",
  NO_SHOW: "NO_SHOW",
} as const;
export type ReservationStatus =
  (typeof RESERVATION_STATUS)[keyof typeof RESERVATION_STATUS];

export const ROOM_STATUS = {
  AVAILABLE: "AVAILABLE",
  OCCUPIED: "OCCUPIED",
  DIRTY: "DIRTY",
  CLEANING: "CLEANING",
  OUT_OF_SERVICE: "OUT_OF_SERVICE",
} as const;
export type RoomStatus = (typeof ROOM_STATUS)[keyof typeof ROOM_STATUS];

export const LICENSE_STATUS = {
  ACTIVE: "ACTIVE",
  SUSPENDED: "SUSPENDED",
  EXPIRED: "EXPIRED",
  REVOKED: "REVOKED",
} as const;
export type LicenseStatus = (typeof LICENSE_STATUS)[keyof typeof LICENSE_STATUS];

export const PAYMENT_METHOD = {
  CASH: "CASH",
  CARD: "CARD",
  MOBILE_MONEY: "MOBILE_MONEY",
  CREDIT: "CREDIT",
} as const;
export type PaymentMethod = (typeof PAYMENT_METHOD)[keyof typeof PAYMENT_METHOD];

export const INVOICE_STATUS = {
  OPEN: "OPEN",
  CLOSED: "CLOSED",
  CANCELLED: "CANCELLED",
} as const;
export type InvoiceStatus = (typeof INVOICE_STATUS)[keyof typeof INVOICE_STATUS];

export const INVOICE_LINE_CATEGORY = {
  ROOM: "ROOM",
  SERVICE: "SERVICE",
  TAX: "TAX",
  OTHER: "OTHER",
} as const;
export type InvoiceLineCategory =
  (typeof INVOICE_LINE_CATEGORY)[keyof typeof INVOICE_LINE_CATEGORY];

export const CASH_SESSION_STATUS = {
  OPEN: "OPEN",
  CLOSED: "CLOSED",
} as const;
export type CashSessionStatus =
  (typeof CASH_SESSION_STATUS)[keyof typeof CASH_SESSION_STATUS];

export const HOUSEKEEPING_STATUS = {
  PENDING: "PENDING",
  IN_PROGRESS: "IN_PROGRESS",
  DONE: "DONE",
  VERIFIED: "VERIFIED",
} as const;
export type HousekeepingStatus =
  (typeof HOUSEKEEPING_STATUS)[keyof typeof HOUSEKEEPING_STATUS];

export const MAINTENANCE_PRIORITY = {
  LOW: "LOW",
  MEDIUM: "MEDIUM",
  HIGH: "HIGH",
  URGENT: "URGENT",
} as const;
export type MaintenancePriority =
  (typeof MAINTENANCE_PRIORITY)[keyof typeof MAINTENANCE_PRIORITY];

export const MAINTENANCE_STATUS = {
  OPEN: "OPEN",
  IN_PROGRESS: "IN_PROGRESS",
  RESOLVED: "RESOLVED",
  CLOSED: "CLOSED",
} as const;
export type MaintenanceStatus =
  (typeof MAINTENANCE_STATUS)[keyof typeof MAINTENANCE_STATUS];

export const CURRENCY_DEFAULT = "XAF";

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

/** Verrouillage de compte apres des echecs de connexion repetes (anti brute-force). */
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_DURATION_MINUTES = 15;

export const PASSWORD_RESET_TOKEN_TTL_MINUTES = 60;
