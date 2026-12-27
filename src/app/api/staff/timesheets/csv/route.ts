import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { csvCell } from "@/lib/clock";
import { periodQuerySchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { env } from "@/server/env";
import { handle, parseQuery } from "@/server/http";
import { timesheetsWithToast } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";
import { toastConfig, toastTimeEntries } from "@/server/toast";

const HEADER = [
  "Person",
  "Role",
  "Date",
  "Clock in",
  "Clock out",
  "Unpaid breaks (min)",
  "Worked (min)",
  "Worked (h)",
  "Shift start",
  "Shift end",
  "Toast POS (h)",
  "Alerts",
];

/** CLK-API-09: one row per session, café time, for payroll. Breaks are unpaid (owner's choice). */
export const GET = handle(async (request: NextRequest) => {
  await connection();
  await requireStaff(MANAGERS);
  const query = parseQuery(request.nextUrl.searchParams, periodQuerySchema);
  const { sessions, toast } = await timesheetsWithToast(query, {
    configured: Boolean(toastConfig()),
    entries: toastTimeEntries,
  });
  const tz = env().CAFE_TIME_ZONE;
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const at = (iso: string | null | undefined) => (iso ? time.format(new Date(iso)) : "");
  const rows = [...sessions].reverse().map((s) => {
    const alerts = [
      s.flags.open && "still clocked in",
      s.flags.missedBreak && "no break after 4.5 h",
      s.flags.outside && "away from the shop",
      s.flags.noLocation && "no location",
      s.flags.offline && "recorded offline",
      s.flags.auto && "clocked out automatically",
      s.flags.edited && "fixed by a manager",
      s.late && "late",
      !s.shiftId && "not on the rota",
    ].filter(Boolean);
    return [
      s.who,
      s.role,
      day.format(new Date(s.clockIn)),
      at(s.clockIn),
      at(s.clockOut),
      s.breakMinutes,
      s.workedMinutes,
      (s.workedMinutes / 60).toFixed(2),
      at(s.shift?.startsAt),
      at(s.shift?.endsAt),
      s.toastMinutes === null ? (toast === "on" ? "0.00" : "") : (s.toastMinutes / 60).toFixed(2),
      alerts.join("; "),
    ];
  });
  const body = [HEADER, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const name = `roots-hours-${day.format(new Date(query.from))}-to-${day.format(new Date(Date.parse(query.to) - 1))}.csv`;
  return new Response(`\uFEFF${body}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
});
