// Kept free of Next.js imports so domain code and tests can use it outside a request.

/** An error with an HTTP status: auth (401/403), rate limit (429) and input (400). */
export class HttpError extends Error {
  readonly status: number;
  readonly field: string | undefined;
  readonly headers: Record<string, string> | undefined;

  constructor(
    status: number,
    message: string,
    options: { field?: string; headers?: Record<string, string> } = {},
  ) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.field = options.field;
    this.headers = options.headers;
  }
}
