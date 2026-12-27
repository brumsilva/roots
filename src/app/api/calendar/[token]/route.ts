import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { shiftsCalendar } from "@/lib/clock";
import { HttpError, handle } from "@/server/http";
import { calendarFeed } from "@/server/operations/clock";
import { clientIp, enforce } from "@/server/rate-limit";

/** CLK-API-06: one person's shifts for Google, Apple or Outlook calendars. Public, behind the token. */
export const GET = handle(async (request: NextRequest, context: RouteContext<"/api/calendar/[token]">) => {
  await connection();
  const token = (await context.params).token.replace(/\.ics$/, "");
  await enforce([{ key: `calendar:${clientIp(request.headers)}`, max: 120, windowSeconds: 3600 }]);
  const feed = await calendarFeed(token);
  if (!feed) throw new HttpError(404, "This calendar link was reset. Get a new one in the app.");
  return new Response(shiftsCalendar(feed), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="roots-shifts.ics"',
      "Cache-Control": "private, max-age=900",
    },
  });
});
