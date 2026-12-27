import { randomBytes } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

// Creates a throwaway database `roots_test_<hex>` on the local Postgres, applies every
// migration in order and drops it at the end. Never touches the development database.

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:55422/postgres";
const MIGRATIONS = path.join(import.meta.dirname, "..", "supabase", "migrations");

// Tests must never call Apple, Google or PassEntry.
for (const key of Object.keys(process.env)) {
  if (/^(APPLE_|GOOGLE_|PASSENTRY_|TOAST_)/.test(key)) delete process.env[key];
}
process.env.SESSION_SECRET ??= "test-secret-that-is-long-enough-for-hs256-signing";
process.env.CAFE_TIME_ZONE ??= "Europe/Dublin";

export type TestDatabase = { name: string; url: string; drop: () => Promise<void> };

export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `roots_test_${randomBytes(6).toString("hex")}`;
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();

  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;
  const client = new pg.Client({ connectionString: url.toString() });
  await client.connect();
  const files = (await readdir(MIGRATIONS)).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    await client.query(await readFile(path.join(MIGRATIONS, file), "utf8"));
  }
  await client.end();

  return {
    name,
    url: url.toString(),
    drop: async () => {
      const cleanup = new pg.Client({ connectionString: ADMIN_URL });
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await cleanup.end();
    },
  };
}

/** Points the app's pool at a fresh database. Call before importing server modules that query. */
export async function useTestDatabase(): Promise<TestDatabase> {
  const database = await createTestDatabase();
  process.env.DATABASE_URL = database.url;
  return database;
}
