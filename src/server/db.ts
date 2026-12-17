import "server-only";
import pg from "pg";
import { databaseUrl, env, multiline } from "./env";

// Timestamps leave the database as ISO strings so API types stay honest (§4.5).
const parseTimestamptz = pg.types.getTypeParser(pg.types.builtins.TIMESTAMPTZ);
// The module can be evaluated more than once per process (one copy per bundle layer), and each copy
// wraps the parser it finds, so the wrapped parser may already return a string.
pg.types.setTypeParser(pg.types.builtins.TIMESTAMPTZ, (value) => {
  if (value === "infinity" || value === "-infinity") return value;
  const parsed = parseTimestamptz(value) as Date | string;
  return typeof parsed === "string" ? parsed : parsed.toISOString();
});
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

/** Anything that can run a query: the pool or a client inside a transaction. */
export type Db = pg.Pool | pg.PoolClient;
export type Tx = pg.PoolClient;

const globalForPg = globalThis as typeof globalThis & { __rootsPool?: pg.Pool };

/** WEB-04: one pool per process, survives hot reloads in development. */
export function pool(): pg.Pool {
  if (globalForPg.__rootsPool) return globalForPg.__rootsPool;

  const config = env();
  const created = new pg.Pool({
    connectionString: databaseUrl(),
    max: Math.min(10, config.PG_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: config.DATABASE_SSL
      ? { ca: multiline(config.DATABASE_CA_CERT), rejectUnauthorized: true }
      : undefined,
  });
  // Without this listener the process crashes when Supabase closes an idle connection.
  created.on("error", (error) => {
    console.error("[db] idle client error", error.message);
  });
  globalForPg.__rootsPool = created;
  return created;
}

export async function query<Row extends pg.QueryResultRow>(
  sql: string,
  params: unknown[] = [],
  db: Db = pool(),
): Promise<Row[]> {
  const result = await db.query<Row>(sql, params);
  return result.rows;
}

export async function queryOne<Row extends pg.QueryResultRow>(
  sql: string,
  params: unknown[] = [],
  db: Db = pool(),
): Promise<Row | undefined> {
  const rows = await query<Row>(sql, params, db);
  return rows[0];
}

export async function withTransaction<T>(work: (tx: Tx) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function closePool(): Promise<void> {
  const current = globalForPg.__rootsPool;
  globalForPg.__rootsPool = undefined;
  await current?.end();
}

/** Postgres unique violation, with the constraint name when there is one. */
export function uniqueViolation(error: unknown): string | null {
  if (error instanceof pg.DatabaseError && error.code === "23505") {
    return error.constraint ?? "";
  }
  return null;
}
