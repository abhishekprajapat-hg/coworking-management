export type ApiSuccess<T> = {
  data: T;
  error: null;
  meta?: Record<string, unknown>;
};

export type ApiFailure = {
  data: null;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  meta?: Record<string, unknown>;
};

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export function ok<T>(data: T, meta?: Record<string, unknown>): ApiSuccess<T> {
  return {
    data,
    error: null,
    ...(meta ? { meta } : {}),
  };
}

export function fail(code: string, message: string, details?: Record<string, unknown>): ApiFailure {
  return {
    data: null,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  };
}
