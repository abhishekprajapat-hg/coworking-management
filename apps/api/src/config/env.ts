import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

for (const envPath of [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "../../.env"),
  path.resolve(process.cwd(), "../../../.env"),
]) {
  dotenv.config({ path: envPath, override: false });
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_HOST: z.string().default("0.0.0.0"),
  API_PORT: z.coerce.number().int().positive().default(4000),
  MONGODB_URI: z.string().url("MONGODB_URI must be a valid MongoDB connection URI"),
  CORS_ORIGIN: z.string().min(1, "CORS_ORIGIN is required"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  ACCESS_TOKEN_SECRET: z.string().min(32, "ACCESS_TOKEN_SECRET must be at least 32 characters"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  REFRESH_COOKIE_NAME: z.string().default("tor_refresh"),
  CSRF_COOKIE_NAME: z.string().default("tor_csrf"),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  INVITATION_TTL_DAYS: z.coerce.number().int().positive().default(7),
  LOGIN_MAX_ATTEMPTS: z.coerce.number().int().positive().default(5),
  LOGIN_LOCKOUT_MINUTES: z.coerce.number().int().positive().default(15),
  REDIS_URL: z
    .string()
    .url("REDIS_URL must be a valid Redis connection URI")
    .default("redis://localhost:6379"),
  NOTIFICATION_WORKER_CONCURRENCY: z.coerce.number().int().positive().default(5),
  NOTIFICATION_MAX_ATTEMPTS: z.coerce.number().int().positive().default(3),
  NOTIFICATION_RETRY_BACKOFF_MS: z.coerce.number().int().positive().default(30_000),
  JSON_BODY_LIMIT: z.string().default("1mb"),
  GRACEFUL_SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
});

export type ApiEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): ApiEnv {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    const details = parsed.error.flatten().fieldErrors;
    throw new Error(`Invalid API environment configuration: ${JSON.stringify(details)}`);
  }

  return parsed.data;
}
