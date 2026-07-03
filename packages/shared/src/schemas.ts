import { z } from "zod";
import { PlanCode } from "./plans";
import {
  HOUSEKEEPING_STATUS,
  INVOICE_LINE_CATEGORY,
  MAINTENANCE_PRIORITY,
  MAINTENANCE_STATUS,
  PAYMENT_METHOD,
  ROOM_STATUS,
} from "./constants";

/**
 * Schemas Zod partages entre l'API (validation serveur, source de verite) et
 * le frontend (validation cote client pour l'UX). La validation serveur
 * reste toujours l'autorite finale.
 */

export const emailSchema = z.string().trim().toLowerCase().email();

export const passwordSchema = z
  .string()
  .min(10, "Le mot de passe doit contenir au moins 10 caracteres")
  .max(128)
  .regex(/[a-z]/, "Doit contenir une minuscule")
  .regex(/[A-Z]/, "Doit contenir une majuscule")
  .regex(/[0-9]/, "Doit contenir un chiffre");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginDto = z.infer<typeof loginSchema>;

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20),
});
export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;

export const createHotelSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(2).max(80),
  address: z.string().trim().min(2).max(200),
  phone: z.string().trim().min(6).max(20),
  planCode: z.nativeEnum(PlanCode),
});
export type CreateHotelDto = z.infer<typeof createHotelSchema>;

export const onboardHotelSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  hotel: z.object({
    name: z.string().trim().min(2).max(120),
    city: z.string().trim().min(2).max(80),
    address: z.string().trim().min(2).max(200),
    phone: z.string().trim().min(6).max(20),
  }),
  admin: z.object({
    email: emailSchema,
    password: passwordSchema,
    firstName: z.string().trim().min(1).max(80),
    lastName: z.string().trim().min(1).max(80),
  }),
  planCode: z.nativeEnum(PlanCode),
  licenseExpiresAt: z.coerce.date(),
});
export type OnboardHotelDto = z.infer<typeof onboardHotelSchema>;

export const generateLicenseSchema = z.object({
  hotelId: z.string().uuid(),
  planCode: z.nativeEnum(PlanCode),
  expiresAt: z.coerce.date(),
  maxSitesOverride: z.number().int().positive().optional(),
  maxRoomsOverride: z.number().int().positive().optional(),
  maxUsersOverride: z.number().int().positive().optional(),
});
export type GenerateLicenseDto = z.infer<typeof generateLicenseSchema>;

export const renewLicenseSchema = z.object({
  expiresAt: z.coerce.date(),
});
export type RenewLicenseDto = z.infer<typeof renewLicenseSchema>;

export const activateLicenseSchema = z.object({
  licenseKey: z.string().trim().min(10).max(64),
  hotelId: z.string().uuid(),
  deviceFingerprint: z.string().trim().min(8).max(200),
  deviceLabel: z.string().trim().min(1).max(120),
});
export type ActivateLicenseDto = z.infer<typeof activateLicenseSchema>;

export const createRoomSchema = z.object({
  hotelId: z.string().uuid(),
  number: z.string().trim().min(1).max(10),
  floor: z.string().trim().max(10).optional(),
  type: z.string().trim().min(2).max(50),
  capacity: z.number().int().min(1).max(20),
  baseRate: z.number().nonnegative(),
});
export type CreateRoomDto = z.infer<typeof createRoomSchema>;

export const updateRoomStatusSchema = z.object({
  status: z.nativeEnum(ROOM_STATUS),
});
export type UpdateRoomStatusDto = z.infer<typeof updateRoomStatusSchema>;

export const createGuestSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(6).max(20).optional(),
  email: z.string().trim().email().optional(),
  idDocumentType: z.string().trim().max(40).optional(),
  idDocumentNumber: z.string().trim().max(60).optional(),
});
export type CreateGuestDto = z.infer<typeof createGuestSchema>;

export const createReservationSchema = z
  .object({
    hotelId: z.string().uuid(),
    roomId: z.string().uuid(),
    guest: createGuestSchema,
    checkInDate: z.coerce.date(),
    checkOutDate: z.coerce.date(),
    adults: z.number().int().min(1).max(20).default(1),
    children: z.number().int().min(0).max(20).default(0),
    notes: z.string().trim().max(500).optional(),
  })
  .refine((data) => data.checkOutDate > data.checkInDate, {
    message: "La date de depart doit etre apres la date d'arrivee",
    path: ["checkOutDate"],
  });
export type CreateReservationDto = z.infer<typeof createReservationSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});
export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20).max(200),
  newPassword: passwordSchema,
});
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

export const addInvoiceLineSchema = z.object({
  description: z.string().trim().min(1).max(200),
  category: z.nativeEnum(INVOICE_LINE_CATEGORY),
  quantity: z.number().int().min(1).max(1000).default(1),
  unitPrice: z.number().nonnegative(),
});
export type AddInvoiceLineDto = z.infer<typeof addInvoiceLineSchema>;

export const recordPaymentSchema = z
  .object({
    invoiceId: z.string().uuid(),
    amount: z.number().positive(),
    method: z.nativeEnum(PAYMENT_METHOD),
    reference: z.string().trim().max(120).optional(),
    cashSessionId: z.string().uuid().optional(),
  })
  .refine((data) => data.method !== PAYMENT_METHOD.MOBILE_MONEY || !!data.reference, {
    message: "La reference de transaction mobile money est obligatoire",
    path: ["reference"],
  });
export type RecordPaymentDto = z.infer<typeof recordPaymentSchema>;

export const openCashSessionSchema = z.object({
  openingBalance: z.number().nonnegative(),
});
export type OpenCashSessionDto = z.infer<typeof openCashSessionSchema>;

export const closeCashSessionSchema = z.object({
  closingBalance: z.number().nonnegative(),
});
export type CloseCashSessionDto = z.infer<typeof closeCashSessionSchema>;

export const createHousekeepingTaskSchema = z.object({
  roomId: z.string().uuid(),
  type: z.string().trim().min(2).max(40).default("CLEANING"),
  notes: z.string().trim().max(500).optional(),
});
export type CreateHousekeepingTaskDto = z.infer<typeof createHousekeepingTaskSchema>;

export const updateHousekeepingStatusSchema = z.object({
  status: z.nativeEnum(HOUSEKEEPING_STATUS),
  assignedToUserId: z.string().uuid().optional(),
});
export type UpdateHousekeepingStatusDto = z.infer<typeof updateHousekeepingStatusSchema>;

export const createMaintenanceTicketSchema = z.object({
  roomId: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(150),
  description: z.string().trim().min(2).max(1000),
  priority: z.nativeEnum(MAINTENANCE_PRIORITY).default(MAINTENANCE_PRIORITY.MEDIUM),
});
export type CreateMaintenanceTicketDto = z.infer<typeof createMaintenanceTicketSchema>;

export const updateMaintenanceTicketSchema = z.object({
  status: z.nativeEnum(MAINTENANCE_STATUS),
  assignedToUserId: z.string().uuid().optional(),
});
export type UpdateMaintenanceTicketDto = z.infer<typeof updateMaintenanceTicketSchema>;
