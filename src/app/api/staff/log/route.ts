import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { MANAGERS } from "@/lib/types";
import { handle, json } from "@/server/http";
import { LOG_AREAS, type LogArea, activityLog } from "@/server/operations/team-log";
import { requireStaff } from "@/server/session";

/** PainelAtividades "Log". Owners and managers. `?area=stamps|stock|messages|team|…` */
export const GET = handle(async (request: NextRequest) => {
  await connection();
  await requireStaff(MANAGERS);
  const area = request.nextUrl.searchParams.get("area");
  const known = LOG_AREAS.includes(area as LogArea) ? (area as LogArea) : undefined;
  return json({ log: await activityLog({ area: known, limit: 200 }) });
});
