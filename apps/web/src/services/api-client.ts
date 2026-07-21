import type { ApiResponse } from "@the-office-on-rent/shared";
import { webEnv } from "../config/env.js";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  const body = (await response.json()) as ApiResponse<T>;

  if (!response.ok || body.error) {
    throw new ApiClientError(
      response.status,
      body.error?.code ?? "HTTP_ERROR",
      body.error?.message ?? "Request failed",
    );
  }

  return body.data;
}

export async function apiGet<T>(path: string, accessToken?: string): Promise<T> {
  const response = await fetch(`${webEnv.VITE_API_BASE_URL}${path}`, {
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
  });

  return parseResponse<T>(response);
}

export async function apiPost<T>(
  path: string,
  payload?: Record<string, unknown>,
  accessToken?: string,
): Promise<T> {
  const response = await fetch(`${webEnv.VITE_API_BASE_URL}${path}`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });

  return parseResponse<T>(response);
}

export async function apiPatch<T>(
  path: string,
  payload?: Record<string, unknown>,
  accessToken?: string,
): Promise<T> {
  const response = await fetch(`${webEnv.VITE_API_BASE_URL}${path}`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });

  return parseResponse<T>(response);
}
