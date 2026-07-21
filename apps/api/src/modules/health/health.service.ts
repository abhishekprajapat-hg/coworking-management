import type { DatabaseState } from "../../config/database.js";

export type HealthPayload = {
  status: "ok";
  service: "the-office-on-rent-api";
  timestamp: string;
};

export type ReadyPayload = {
  status: "ready" | "not_ready";
  checks: {
    database: DatabaseState;
  };
};

export function getHealth(): HealthPayload {
  return {
    status: "ok",
    service: "the-office-on-rent-api",
    timestamp: new Date().toISOString(),
  };
}

export function getReadiness(database: DatabaseState): ReadyPayload {
  return {
    status: database.isConnected ? "ready" : "not_ready",
    checks: {
      database,
    },
  };
}
