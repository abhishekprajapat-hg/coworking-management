import request from "supertest";
import { describe, expect, it } from "vitest";
import { createLogger } from "../src/config/logger.js";
import { createApp } from "../src/app.js";

const logger = createLogger({ LOG_LEVEL: "silent", NODE_ENV: "test" });
const testEnv = {
  NODE_ENV: "test" as const,
  API_HOST: "127.0.0.1",
  API_PORT: 4000,
  MONGODB_URI: "mongodb://127.0.0.1:27017/test",
  CORS_ORIGIN: "http://localhost:5173",
  LOG_LEVEL: "silent" as const,
  ACCESS_TOKEN_SECRET: "test-access-token-secret-with-32-characters",
  ACCESS_TOKEN_TTL_SECONDS: 900,
  REFRESH_TOKEN_TTL_DAYS: 30,
  REFRESH_COOKIE_NAME: "tor_refresh",
  CSRF_COOKIE_NAME: "tor_csrf",
  PASSWORD_RESET_TTL_MINUTES: 30,
  INVITATION_TTL_DAYS: 7,
  LOGIN_MAX_ATTEMPTS: 5,
  LOGIN_LOCKOUT_MINUTES: 15,
};

const app = createApp({
  env: testEnv,
  logger,
});

describe("health endpoints", () => {
  it("returns service health", async () => {
    const response = await request(app).get("/health").expect(200);

    expect(response.body.data.status).toBe("ok");
    expect(response.body.error).toBeNull();
  });

  it("returns not ready when database is disconnected", async () => {
    const response = await request(app).get("/ready").expect(503);

    expect(response.body.data.status).toBe("not_ready");
    expect(response.body.data.checks.database.isConnected).toBe(false);
  });
});
