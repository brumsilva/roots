import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { periodQuerySchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, json, parseQuery } from "@/server/http";
import { timesheetsWithToast } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";
import { toastConfig, toastTimeEntries } from "@/server/toast";

/** CLK-API-07: sessions with hours, breaks, alerts and the Toast POS hours. Owners and managers. */
export const GET = handle(async (request: NextRequest) => {
  await connection();
  await requireStaff(MANAGERS);
  const query = parseQuery(request.nextUrl.searchParams, periodQuerySchema);
  // Toast POS hours ride along when Toast is set up; the app's clock is the record.
  return json(await timesheetsWithToast(query, { configured: Boolean(toastConfig()), entries: toastTimeEntries }));
});
