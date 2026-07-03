import { z } from "zod";

/**
 * Validation stricte des variables d'environnement au demarrage.
 * L'application refuse de demarrer si une valeur critique est absente ou
 * invalide (fail-closed) plutot que de tourner avec une config degradee.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3001),

  DATABASE_URL: z.string().min(1, "DATABASE_URL est requis"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),

  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET doit faire au moins 32 caracteres"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET doit faire au moins 32 caracteres"),

  LICENSE_SIGNING_SECRET: z
    .string()
    .min(32, "LICENSE_SIGNING_SECRET doit faire au moins 32 caracteres"),

  CORS_ORIGIN: z.string().default("http://localhost:3000"),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Configuration d'environnement invalide:\n${issues}`);
  }
  return result.data;
}
