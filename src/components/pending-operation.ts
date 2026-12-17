import { ApiError, api } from "@/lib/api-client";

/**
 * WEB-05. A counter action keeps the same idempotency key while its endpoint and body stay the
 * same and no definitive answer arrived. Tapping again after a network failure can't count twice.
 */
export class PendingOperation {
  private signature: string | null = null;
  private key: string | null = null;
  private readonly newKey: () => string;

  constructor(newKey: () => string = () => crypto.randomUUID()) {
    this.newKey = newKey;
  }

  static signatureOf(endpoint: string, body: unknown): string {
    return `${endpoint} ${canonical(body)}`;
  }

  /** The key to send for this endpoint and body. */
  keyFor(endpoint: string, body: unknown): string {
    const signature = PendingOperation.signatureOf(endpoint, body);
    if (signature !== this.signature || !this.key) {
      this.signature = signature;
      this.key = this.newKey();
    }
    return this.key;
  }

  /** A definitive answer (2xx or 4xx): the next operation gets a fresh key. */
  settle(): void {
    this.signature = null;
    this.key = null;
  }

  async send<T>(endpoint: string, body: unknown): Promise<T> {
    const idempotencyKey = this.keyFor(endpoint, body);
    try {
      const result = await api<T>(endpoint, { body, idempotencyKey });
      this.settle();
      return result;
    } catch (error) {
      if (!(error instanceof ApiError) || !error.retryable) this.settle();
      throw error;
    }
  }
}

/** JSON with sorted keys, so `{a, b}` and `{b, a}` are the same operation. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
