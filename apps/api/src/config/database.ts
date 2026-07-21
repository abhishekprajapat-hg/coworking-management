import mongoose from "mongoose";
import type { Logger } from "pino";

export type DatabaseState = {
  isConnected: boolean;
  readyState: number;
};

export function getDatabaseState(): DatabaseState {
  return {
    isConnected: mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
  };
}

export async function connectDatabase(mongodbUri: string, logger: Logger): Promise<void> {
  mongoose.connection.on("connected", () => logger.info("MongoDB connection established"));
  mongoose.connection.on("disconnected", () => logger.warn("MongoDB connection disconnected"));
  mongoose.connection.on("error", (error) => logger.error({ error }, "MongoDB connection error"));

  await mongoose.connect(mongodbUri, {
    serverSelectionTimeoutMS: 5000,
  });
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
