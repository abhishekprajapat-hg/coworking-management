import crypto from "node:crypto";
import type { NotificationChannel } from "@the-office-on-rent/shared";

export type DeliveryRequest = {
  channel: NotificationChannel;
  recipient?: string;
  subject: string;
  body: string;
  idempotencyKey: string;
};

export type DeliveryResult = {
  accepted: boolean;
  providerName: string;
  providerMessageId?: string;
  response: Record<string, unknown>;
  failureReason?: string;
};

export type NotificationProvider = {
  channel: NotificationChannel;
  send(request: DeliveryRequest): Promise<DeliveryResult>;
};

export function sanitizeFailureReason(reason: unknown): string {
  return String(reason ?? "Provider failed")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[phone]")
    .slice(0, 240);
}

export class DevelopmentLoggingProvider implements NotificationProvider {
  constructor(public readonly channel: NotificationChannel) {}

  async send(request: DeliveryRequest): Promise<DeliveryResult> {
    return {
      accepted: true,
      providerName: "development-log",
      providerMessageId: crypto
        .createHash("sha256")
        .update(`${request.channel}:${request.idempotencyKey}`)
        .digest("hex")
        .slice(0, 24),
      response: {
        mode: "logged_only",
        channel: request.channel,
        recipientPresent: Boolean(request.recipient),
      },
    };
  }
}
