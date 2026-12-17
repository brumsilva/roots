import { connection } from "next/server";
import { query } from "@/server/db";
import { json } from "@/server/http";

/** API-H1: Render's health check. */
export async function GET() {
  await connection();
  try {
    await query(`SELECT 1 FROM members LIMIT 1`);
    return json({ status: "ok" });
  } catch (error) {
    console.error("[health] database unavailable", error);
    return json({ status: "unavailable" }, { status: 503 });
  }
}
