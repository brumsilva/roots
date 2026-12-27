import "server-only";
import { z } from "zod";

// Spec §8. Parsed on every call (cheap) so tests can change process.env between cases.
// Nothing here is required at build time: each consumer asks for what it needs.

const blank = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);
const text = z.preprocess(blank, z.string().optional());
const bool = z.preprocess(blank, z.enum(["true", "false"]).optional()).transform((v) => v === "true");
const number = z.preprocess(blank, z.coerce.number().finite().optional());

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

  DATABASE_URL: text,
  DATABASE_SSL: bool,
  DATABASE_CA_CERT: text,
  PG_POOL_MAX: z.preprocess(blank, z.coerce.number().int().min(1).max(10).optional()),

  SESSION_SECRET: text,
  STAFF_EMAIL: text,
  STAFF_PASSWORD: text,

  CAFE_NAME: z.preprocess(blank, z.string().default("Roots Café")),
  CAFE_LOCATION_NAME: z.preprocess(blank, z.string().default("Drury Street")),
  CAFE_TIME_ZONE: z.preprocess(blank, z.string().default("Europe/Dublin")),
  REWARD_UNIT_COST_EUR: number,
  CAFE_LATITUDE: number,
  CAFE_LONGITUDE: number,
  PUBLIC_BASE_URL: text,
  // Bearer token for POST /api/jobs/run (a cron that sends scheduled messages and drains the queues).
  JOBS_SECRET: text,

  APPLE_PASS_TYPE_ID: text,
  APPLE_TEAM_ID: text,
  APPLE_ORGANIZATION_NAME: text,
  APPLE_SIGNER_CERT_PATH: text,
  APPLE_SIGNER_KEY_PATH: text,
  APPLE_SIGNER_KEY_PASSPHRASE: text,
  APPLE_WWDR_CERT_PATH: text,
  APPLE_WEB_SERVICE_URL: text,

  APPLE_APNS_KEY_PATH: text,
  APPLE_APNS_PRIVATE_KEY: text,
  APPLE_APNS_KEY_ID: text,
  APNS_ENVIRONMENT: z.preprocess(blank, z.enum(["sandbox", "production"]).default("sandbox")),
  IOS_BUNDLE_ID: text,

  PASSENTRY_API_KEY: text,
  PASSENTRY_TEMPLATE_ID: text,
  PASSENTRY_FIELD_STAMPS: text,

  GOOGLE_WALLET_ISSUER_ID: text,
  GOOGLE_WALLET_CLIENT_EMAIL: text,
  GOOGLE_WALLET_PRIVATE_KEY: text,
  GOOGLE_WALLET_ORIGIN: text,
  GOOGLE_WALLET_LOGO_URL: text,

  // Toast POS, read only (Standard API access): people, jobs and the clock-ins made on the POS.
  TOAST_CLIENT_ID: text,
  TOAST_CLIENT_SECRET: text,
  TOAST_API_HOSTNAME: z.preprocess(blank, z.string().url().default("https://ws-api.toasttab.com")),
  TOAST_RESTAURANT_GUID: text,
});

export type Env = z.infer<typeof schema>;

export function env(): Env {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Invalid environment variable ${issue?.path.join(".")}: ${issue?.message}`);
  }
  return parsed.data;
}

export function databaseUrl(): string {
  const url = env().DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local.");
  return url;
}

/** SEC-02: in production the secret must have at least 32 characters. */
export function sessionSecret(): string {
  const { SESSION_SECRET: secret, NODE_ENV } = env();
  if (!secret) throw new Error("SESSION_SECRET is not set. Generate one with `openssl rand -base64 48`.");
  if (NODE_ENV === "production" && secret.length < 32) {
    throw new Error("SESSION_SECRET must have at least 32 characters in production.");
  }
  return secret;
}

/** Turns `\n` written in an env value back into real line breaks (PEM keys and certificates). */
export function multiline(value: string | undefined): string | undefined {
  return value?.replace(/\\n/g, "\n");
}
