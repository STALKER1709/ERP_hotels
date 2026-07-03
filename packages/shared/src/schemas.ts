import { z } from "zod";
import { PlanCode } from "./plans";
import { ROOM_STATUS } from "./constants";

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
