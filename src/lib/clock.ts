// Pure rules of the time clock (docs/clock-in-requirements.md). No database here, so the server,
// the tests and any client can share them.

export type PunchKind = "clock_in" | "break_start" | "break_end" | "clock_out";
export type ClockState = "off" | "working" | "break";
export type Geofence = "inside" | "outside" | "unknown";
export type PunchSource = "app" | "offline" | "manager" | "auto";

export type Punch = {
  id: string;
  staffId: string;
  kind: PunchKind;
  at: string;
  source: PunchSource;
  geofence: Geofence;
  distanceM: number | null;
  breakMinutes: number | null;
  shiftId: string | null;
  reason: string | null;
  /** True when this row replaced an earlier one (a manager's fix). */
  edited: boolean;
};

export type Session = {
  staffId: string;
  shiftId: string | null;
  clockIn: string;
  clockOut: string | null;
  breaks: { start: string; end: string | null; minutes: number }[];
  workedMinutes: number;
  breakMinutes: number;
  punches: Punch[];
  flags: {
    outside: boolean;
    noLocation: boolean;
    offline: boolean;
    auto: boolean;
    edited: boolean;
    missedBreak: boolean;
    open: boolean;
  };
};

/** What can follow each state (CLK-RF-01). On a break, clocking out also ends the break. */
export const NEXT: Record<ClockState, PunchKind[]> = {
  off: ["clock_in"],
  working: ["break_start", "clock_out"],
  break: ["break_end", "clock_out"],
};

export function stateAfter(kind: PunchKind | null): ClockState {
  if (kind === "clock_in" || kind === "break_end") return "working";
  if (kind === "break_start") return "break";
  return "off";
}

const minutesBetween = (a: string, b: string) => Math.max(0, (Date.parse(b) - Date.parse(a)) / 60_000);

/**
 * Turns one person's punches (oldest first, fixes already applied) into working sessions. A
 * punch out of order is kept in the session's list but doesn't change the sums, so a manager sees it.
 */
export function sessionsFrom(punches: Punch[], now = new Date()): Session[] {
  const sessions: Session[] = [];
  let current: Session | null = null;
  const nowIso = now.toISOString();

  const close = (session: Session) => {
    const end = session.clockOut ?? nowIso;
    for (const item of session.breaks) item.minutes = Math.round(minutesBetween(item.start, item.end ?? end));
    session.breakMinutes = session.breaks.reduce((sum, item) => sum + item.minutes, 0);
    session.workedMinutes = Math.max(0, Math.round(minutesBetween(session.clockIn, end)) - session.breakMinutes);
    session.flags.open = session.clockOut === null;
    session.flags.missedBreak = missedBreak(session.workedMinutes, session.breaks);
    sessions.push(session);
  };

  for (const punch of punches) {
    if (punch.kind === "clock_in") {
      if (current) close(current);
      current = {
        staffId: punch.staffId,
        shiftId: punch.shiftId,
        clockIn: punch.at,
        clockOut: null,
        breaks: [],
        workedMinutes: 0,
        breakMinutes: 0,
        punches: [],
        flags: {
          outside: false,
          noLocation: false,
          offline: false,
          auto: false,
          edited: false,
          missedBreak: false,
          open: true,
        },
      };
    }
    if (!current) continue;
    current.punches.push(punch);
    if (punch.geofence === "outside") current.flags.outside = true;
    if (punch.geofence === "unknown" && punch.source !== "manager" && punch.source !== "auto") {
      current.flags.noLocation = true;
    }
    if (punch.source === "offline") current.flags.offline = true;
    if (punch.source === "auto") current.flags.auto = true;
    if (punch.source === "manager" || punch.edited) current.flags.edited = true;
    const lastBreak = current.breaks.at(-1);
    if (punch.kind === "break_start" && (!lastBreak || lastBreak.end)) {
      current.breaks.push({ start: punch.at, end: null, minutes: 0 });
    } else if (punch.kind === "break_end" && lastBreak && !lastBreak.end) {
      lastBreak.end = punch.at;
    } else if (punch.kind === "clock_out") {
      if (lastBreak && !lastBreak.end) lastBreak.end = punch.at;
      current.clockOut = punch.at;
      close(current);
      current = null;
    }
  }
  if (current) close(current);
  return sessions;
}

/**
 * Organisation of Working Time Act 1997, s. 12: 15 minutes after 4 hours 30 minutes, and 30
 * minutes (which may include the first 15) once the day passes 6 hours.
 */
export function missedBreak(workedMinutes: number, breaks: { minutes: number }[]): boolean {
  const total = breaks.reduce((sum, item) => sum + item.minutes, 0);
  const longest = breaks.reduce((max, item) => Math.max(max, item.minutes), 0);
  if (workedMinutes > 6 * 60) return total < 30 || longest < 15;
  if (workedMinutes > 4.5 * 60) return longest < 15;
  return false;
}

/**
 * The break timer the phone starts on "Start break": 30 minutes when the day is (or is planned to
 * be) longer than 6 hours and those 30 aren't taken yet, otherwise 15.
 */
export function suggestedBreakMinutes(input: {
  shiftMinutes: number | null;
  workedMinutes: number;
  breakTakenMinutes: number;
}): 15 | 30 {
  const long = (input.shiftMinutes ?? 0) > 6 * 60 || input.workedMinutes >= 6 * 60;
  const owed = (long ? 30 : 15) - input.breakTakenMinutes;
  return owed >= 30 ? 30 : 15;
}

/** Metres between two points (haversine). Good to a metre at shop distances. */
export function distanceMetres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h))));
}

/**
 * "inside", "outside" or "unknown" (CLK-LOC-04). A reading whose error is bigger than twice the
 * radius can't tell either way.
 */
export function geofenceFor(
  shop: { lat: number; lng: number; radiusM: number } | null,
  reading: { lat: number; lng: number; accuracyM: number | null } | null,
): { geofence: Geofence; distanceM: number | null } {
  if (!shop || !reading) return { geofence: "unknown", distanceM: null };
  const distanceM = distanceMetres(shop, reading);
  if (distanceM <= shop.radiusM) return { geofence: "inside", distanceM };
  if ((reading.accuracyM ?? 0) > shop.radiusM * 2) return { geofence: "unknown", distanceM };
  return { geofence: "outside", distanceM };
}

// --- Calendar feed (RFC 5545) -------------------------------------------------------------------

const icsDate = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

/** Commas, semicolons, backslashes and new lines are escaped (RFC 5545 §3.3.11). */
const icsText = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Lines longer than 75 octets fold onto the next with a leading space (§3.1). */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(bytes.length, start + (start === 0 ? 75 : 74));
    // Never split a UTF-8 character.
    while (end < bytes.length && (bytes[end]! & 0xc0) === 0x80) end--;
    parts.push(decoder.decode(bytes.subarray(start, end)));
    start = end;
  }
  return parts.join("\r\n ");
}

export type CalendarShift = { id: string; startsAt: string; endsAt: string; role: string; updatedAt: string };

/** One person's shifts as a calendar. Only times, the role and the shop: no colleagues (CLK-RF-42). */
export function shiftsCalendar(input: {
  shop: { name: string; address: string };
  shifts: CalendarShift[];
  now?: Date;
}): string {
  const stamp = icsDate((input.now ?? new Date()).toISOString());
  const where = [input.shop.name, input.shop.address].filter(Boolean).join(", ");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Roots Cafe Club//Shifts//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${icsText(`${input.shop.name} shifts`)}`,
    "X-WR-TIMEZONE:Europe/Dublin",
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const shift of input.shifts) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:shift-${shift.id}@roots-cafe-club`,
      `DTSTAMP:${stamp}`,
      `LAST-MODIFIED:${icsDate(shift.updatedAt)}`,
      `DTSTART:${icsDate(shift.startsAt)}`,
      `DTEND:${icsDate(shift.endsAt)}`,
      `SUMMARY:${icsText(`${input.shop.name}: ${shift.role} shift`)}`,
      `LOCATION:${icsText(where)}`,
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return `${lines.map(fold).join("\r\n")}\r\n`;
}

/** "Add to Google Calendar" for one shift (unofficial but stable `action=TEMPLATE` link). */
export function googleCalendarLink(input: {
  title: string;
  startsAt: string;
  endsAt: string;
  location: string;
}): string {
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${icsDate(input.startsAt)}/${icsDate(input.endsAt)}`,
    ctz: "Europe/Dublin",
    location: input.location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** CSV cell: quoted when it holds a comma, quote or new line (RFC 4180). */
export const csvCell = (value: string | number | null | undefined) => {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
