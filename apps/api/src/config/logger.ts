import pino from "pino";
import type { ApiEnv } from "./env.js";

export function createLogger(env: Pick<ApiEnv, "LOG_LEVEL" | "NODE_ENV">) {
  return pino({
    level: env.LOG_LEVEL,
    base: env.NODE_ENV === "production" ? undefined : null,
    redact: ["req.headers.authorization", "req.headers.cookie"],
  });
}
