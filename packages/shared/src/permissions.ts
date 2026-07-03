/**
 * Permissions granulaires (RBAC). Un Role est une collection nommee de
 * permissions ; les guards backend verifient toujours la permission, jamais
 * le nom du role, pour rester ouverts a des roles personnalises futurs.
 */
export const Permission = {
  HOTEL_CREATE: "hotel:create",
  HOTEL_READ: "hotel:read",
  HOTEL_UPDATE: "hotel:update",
  HOTEL_DELETE: "hotel:delete",

  ROOM_CREATE: "room:create",
  ROOM_READ: "room:read",
  ROOM_UPDATE: "room:update",
  ROOM_DELETE: "room:delete",

  RESERVATION_CREATE: "reservation:create",
  RESERVATION_READ: "reservation:read",
  RESERVATION_UPDATE: "reservation:update",
  RESERVATION_CANCEL: "reservation:cancel",
  RESERVATION_CHECKIN: "reservation:checkin",
  RESERVATION_CHECKOUT: "reservation:checkout",

  INVOICE_READ: "invoice:read",
  INVOICE_CREATE: "invoice:create",
  PAYMENT_CREATE: "payment:create",
  CASH_SESSION_OPEN: "cash_session:open",
  CASH_SESSION_CLOSE: "cash_session:close",

  HOUSEKEEPING_READ: "housekeeping:read",
  HOUSEKEEPING_UPDATE: "housekeeping:update",

  MAINTENANCE_READ: "maintenance:read",
  MAINTENANCE_CREATE: "maintenance:create",
  MAINTENANCE_UPDATE: "maintenance:update",

  USER_CREATE: "user:create",
  USER_READ: "user:read",
  USER_UPDATE: "user:update",
  USER_DELETE: "user:delete",

  REPORT_READ: "report:read",

  LICENSE_MANAGE: "license:manage",
  LICENSE_ACTIVATE: "license:activate",
  LICENSE_READ: "license:read",

  AUDIT_READ: "audit:read",
} as const;

export type Permission = (typeof Permission)[keyof typeof Permission];

export const RoleName = {
  SUPER_ADMIN: "SUPER_ADMIN",
  HOTEL_ADMIN: "HOTEL_ADMIN",
  RECEPTION: "RECEPTION",
  CASHIER: "CASHIER",
  HOUSEKEEPING: "HOUSEKEEPING",
  MAINTENANCE: "MAINTENANCE",
  ACCOUNTING: "ACCOUNTING",
  DIRECTION: "DIRECTION",
} as const;

export type RoleName = (typeof RoleName)[keyof typeof RoleName];

const ALL_PERMISSIONS = Object.values(Permission);

/** Permissions par defaut attribuees a la creation d'un role standard. */
export const DEFAULT_ROLE_PERMISSIONS: Record<RoleName, Permission[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS,
  HOTEL_ADMIN: ALL_PERMISSIONS.filter((p) => p !== Permission.LICENSE_MANAGE),
  RECEPTION: [
    Permission.HOTEL_READ,
    Permission.ROOM_READ,
    Permission.ROOM_UPDATE,
    Permission.RESERVATION_CREATE,
    Permission.RESERVATION_READ,
    Permission.RESERVATION_UPDATE,
    Permission.RESERVATION_CANCEL,
    Permission.RESERVATION_CHECKIN,
    Permission.RESERVATION_CHECKOUT,
    Permission.INVOICE_READ,
    Permission.INVOICE_CREATE,
    Permission.HOUSEKEEPING_READ,
  ],
  CASHIER: [
    Permission.RESERVATION_READ,
    Permission.INVOICE_READ,
    Permission.INVOICE_CREATE,
    Permission.PAYMENT_CREATE,
    Permission.CASH_SESSION_OPEN,
    Permission.CASH_SESSION_CLOSE,
  ],
  HOUSEKEEPING: [
    Permission.ROOM_READ,
    Permission.HOUSEKEEPING_READ,
    Permission.HOUSEKEEPING_UPDATE,
    Permission.MAINTENANCE_CREATE,
  ],
  MAINTENANCE: [
    Permission.MAINTENANCE_READ,
    Permission.MAINTENANCE_UPDATE,
    Permission.ROOM_READ,
  ],
  ACCOUNTING: [
    Permission.INVOICE_READ,
    Permission.PAYMENT_CREATE,
    Permission.REPORT_READ,
    Permission.CASH_SESSION_CLOSE,
  ],
  DIRECTION: [
    Permission.HOTEL_READ,
    Permission.ROOM_READ,
    Permission.RESERVATION_READ,
    Permission.INVOICE_READ,
    Permission.REPORT_READ,
    Permission.AUDIT_READ,
  ],
};
