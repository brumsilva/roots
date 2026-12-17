import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import { hashPassword } from "../src/server/passwords";

// Recreates the e2e database (`roots_e2e` on the local Postgres), applies every migration and adds
// one person per role. Run by playwright.config.ts before the server starts. Never the dev database.

const ADMIN_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:55422/postgres";
const E2E_DB = "roots_e2e";
const STAFF_PASSWORD = "e2e-counter-password";
const STAFF = {
  owner: "owner@e2e.roots.test",
  manager: "manager@e2e.roots.test",
  barista: "barista@e2e.roots.test",
} as const;

const admin = new pg.Client({ connectionString: ADMIN_URL });
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS ${E2E_DB} WITH (FORCE)`);
await admin.query(`CREATE DATABASE ${E2E_DB}`);
await admin.end();

const url = new URL(ADMIN_URL);
url.pathname = `/${E2E_DB}`;
const db = new pg.Client({ connectionString: url.toString() });
await db.connect();
const dir = path.join(import.meta.dirname, "..", "supabase", "migrations");
for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
  await db.query(await readFile(path.join(dir, file), "utf8"));
}
const hash = await hashPassword(STAFF_PASSWORD);
const names = { owner: "Aoife Byrne", manager: "Júlia Moreira", barista: "Ana Costa" };
for (const [role, email] of Object.entries(STAFF)) {
  await db.query(`INSERT INTO staff (email, password_hash, role, name) VALUES ($1, $2, $3, $4)`, [
    email,
    hash,
    role,
    names[role as keyof typeof names],
  ]);
}
await db.end();
console.log(`[e2e] ${E2E_DB} ready`);
