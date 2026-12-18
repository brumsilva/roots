import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import pg from "pg";

// Postgres outside Supabase (Neon, or any other): `npm run db:check` and `npm run db:migrate`.
// Reads DATABASE_URL from the environment; prints only the host, never the password.
//
//   check    read only: connects, shows the server and which migrations are applied.
//   migrate  applies the missing migrations in order, each in a transaction, and records them in
//            roots_migrations. Never run it against production without a person confirming (AG-05).

const MIGRATIONS = path.join(import.meta.dirname, "..", "supabase", "migrations");
const command = process.argv[2];
const url = process.env.DATABASE_URL;

if (!url || (command !== "check" && command !== "migrate")) {
  console.error("Usage: DATABASE_URL=postgres://… npm run db:check | db:migrate");
  process.exit(1);
}

const host = new URL(url).host;
const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });

try {
  await client.connect();
  const server = await client.query<{ version: string; db: string }>(
    `SELECT split_part(version(), ' on ', 1) AS version, current_database() AS db`,
  );
  console.log(`Connected to ${host}, database ${server.rows[0]!.db}: ${server.rows[0]!.version}`);

  const files = (await readdir(MIGRATIONS)).filter((f) => f.endsWith(".sql")).sort();
  const tracked = await client.query<{ exists: boolean }>(
    `SELECT to_regclass('public.roots_migrations') IS NOT NULL AS exists`,
  );
  const applied = new Set<string>();
  if (tracked.rows[0]!.exists) {
    for (const row of (await client.query<{ name: string }>(`SELECT name FROM roots_migrations`)).rows)
      applied.add(row.name);
  } else {
    // A database migrated by the Supabase CLI has its own record.
    const supabase = await client.query<{ exists: boolean }>(
      `SELECT to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS exists`,
    );
    if (supabase.rows[0]!.exists) {
      const rows = await client.query<{ version: string }>(`SELECT version FROM supabase_migrations.schema_migrations`);
      for (const { version } of rows.rows) {
        const file = files.find((f) => f.startsWith(`${version}_`));
        if (file) applied.add(file);
      }
    }
  }
  const missing = files.filter((f) => !applied.has(f));
  console.log(`Migrations: ${files.length - missing.length} of ${files.length} applied.`);
  for (const file of missing) console.log(`  missing: ${file}`);

  if (command === "check") {
    if (missing.length === 0) {
      const people = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM staff`);
      console.log(`Tables are there. Staff accounts: ${people.rows[0]!.n}.`);
    }
    process.exitCode = missing.length ? 2 : 0;
  } else {
    await client.query(`CREATE TABLE IF NOT EXISTS public.roots_migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    await client.query(`ALTER TABLE public.roots_migrations ENABLE ROW LEVEL SECURITY`);
    for (const file of applied) {
      await client.query(`INSERT INTO roots_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING`, [file]);
    }
    for (const file of missing) {
      await client.query("BEGIN");
      try {
        await client.query(await readFile(path.join(MIGRATIONS, file), "utf8"));
        await client.query(`INSERT INTO roots_migrations (name) VALUES ($1)`, [file]);
        await client.query("COMMIT");
        console.log(`  applied: ${file}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw new Error(`${file} failed and was rolled back: ${(error as Error).message}`);
      }
    }
    console.log(missing.length ? "Done." : "Nothing to apply.");
  }
} catch (error) {
  console.error(`Could not finish on ${host}: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
