import type { ApiErrorBody } from "./types";

// Browser-side calls to our own API (WEB-02): always `no-store`, typed, en-IE errors.

export const NO_ANSWER = "No answer from the server. Try again: it won’t count twice.";

export class ApiError extends Error {
  readonly status: number;
  readonly field: string | undefined;
  readonly code: string | undefined;
  constructor(status: number, body: Partial<ApiErrorBody>) {
    super(body.error ?? NO_ANSWER);
    this.name = "ApiError";
    this.status = status;
    this.field = body.field;
    this.code = body.code;
  }
  /** No response at all, or a server error: safe to retry with the same key. */
  get retryable() {
    return this.status === 0 || this.status >= 500;
  }
}

export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; idempotencyKey?: string; signal?: AbortSignal } = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      cache: "no-store",
      credentials: "same-origin",
      signal: options.signal,
      headers: {
        Accept: "application/json",
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (error) {
    if ((error as Error).name === "AbortError") throw error;
    throw new ApiError(0, { error: NO_ANSWER });
  }
  const text = await response.text();
  let data: unknown = undefined;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  if (!response.ok) throw new ApiError(response.status, (data as ApiErrorBody | undefined) ?? {});
  return data as T;
}
