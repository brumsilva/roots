import "server-only";
import { unstable_rethrow } from "next/navigation";
import type { NextRequest } from "next/server";
import type { z } from "zod";
import type { ApiErrorBody } from "@/lib/types";
import { DomainError } from "./api-errors";
import { HttpError } from "./http-error";

export { HttpError };

export const GENERIC_ERROR = "Something went wrong on our side. Try again in a moment.";

const NO_STORE = { "Cache-Control": "no-store" };

export function json<T>(data: T, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  for (const [key, value] of Object.entries(NO_STORE)) {
    if (!headers.has(key)) headers.set(key, value);
  }
  return Response.json(data, { ...init, headers });
}

/** SEC-10: domain errors keep their fixed message; anything unexpected is logged and hidden. */
export function errorResponse(error: unknown): Response {
  if (error instanceof DomainError) {
    const body: ApiErrorBody = { error: error.message, code: error.code };
    if (error.field) body.field = error.field;
    return json(body, { status: error.status });
  }
  if (error instanceof HttpError) {
    const body: ApiErrorBody = { error: error.message };
    if (error.field) body.field = error.field;
    return json(body, { status: error.status, headers: error.headers });
  }
  console.error("[api] unexpected error", error);
  return json<ApiErrorBody>({ error: GENERIC_ERROR }, { status: 500 });
}

/**
 * Wraps a route handler so every failure becomes a JSON error.
 * Next.js control-flow errors (redirect, prerender bail-out) are rethrown untouched.
 */
export function handle<Context>(
  handler: (request: NextRequest, context: Context) => Promise<Response>,
): (request: NextRequest, context: Context) => Promise<Response> {
  return async (request, context) => {
    try {
      return await handler(request, context);
    } catch (error) {
      unstable_rethrow(error);
      return errorResponse(error);
    }
  };
}

function fromIssues(issues: z.core.$ZodIssue[]): HttpError {
  const issue = issues[0];
  const field = issue?.path.length ? issue.path.map(String).join(".") : undefined;
  return new HttpError(400, issue?.message ?? "Check the details and try again.", { field });
}

/** SEC-07: every body is validated with zod; invalid JSON is a 400 with an actionable message. */
export async function parseBody<Schema extends z.ZodType>(
  request: Request,
  schema: Schema,
): Promise<z.output<Schema>> {
  let raw: unknown;
  try {
    const text = await request.text();
    raw = text.trim() === "" ? {} : JSON.parse(text);
  } catch {
    throw new HttpError(400, "Send the details as JSON and try again.");
  }
  const result = schema.safeParse(raw);
  if (!result.success) throw fromIssues(result.error.issues);
  return result.data;
}

export function parseQuery<Schema extends z.ZodType>(
  searchParams: URLSearchParams,
  schema: Schema,
): z.output<Schema> {
  const result = schema.safeParse(Object.fromEntries(searchParams));
  if (!result.success) throw fromIssues(result.error.issues);
  return result.data;
}

const IDEMPOTENCY_KEY = /^[\w.:-]+$/;

/** The optional `Idempotency-Key` header (spec §4.2). */
export function idempotencyKey(request: Request): string | undefined {
  const value = request.headers.get("idempotency-key");
  if (value === null || value === "") return undefined;
  if (value.length > 100 || !IDEMPOTENCY_KEY.test(value)) {
    throw new HttpError(400, "Invalid operation key.");
  }
  return value;
}
