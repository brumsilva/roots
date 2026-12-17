/** Only same-site paths are allowed after sign-in ("/app/card"), never "//evil.example" or a full URL. */
export function safeNext(value: unknown, fallback = "/app"): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\"))
    return fallback;
  return value;
}
