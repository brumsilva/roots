import "server-only";
import { createHash, randomBytes } from "node:crypto";
import {
  type CalendarShift,
  type ClockState,
  type Geofence,
  NEXT,
  type Punch,
  type PunchKind,
  type Session,
  geofenceFor,
  sessionsFrom,
  stateAfter,
  suggestedBreakMinutes,
} from "@/lib/clock";
import type { StaffRole } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, type Tx, pool, query, queryOne, withTransaction } from "../db";
import { env } from "../env";
import { STAFF_SHORT_NAME, logStaffAction } from "./team-log";

// The time clock (docs/clock-in-requirements.md). Punches only grow; a fix is a new row that
// replaces or voids an earlier one. Sessions, hours and alerts are derived on read.

/** Fixes applied: a voided punch and a replaced punch drop out, the replacement stays. */
const EFFECTIVE = `NOT p.voids AND NOT EXISTS (SELECT 1 FROM time_punches r WHERE r.replaces_id = p.id)`;

const PUNCH_COLUMNS = `p.id, p.staff_id AS "staffId", p.kind, p.at, p.source, p.geofence, p.distance_m AS "distanceM",
  p.break_minutes AS "breakMinutes", p.shift_id AS "shiftId", p.reason, (p.replaces_id IS NOT NULL) AS edited`;

type Shop = { id: string; name: string; address: string; lat: number | null; lng: number | null; radiusM: number };

async function shop(db: Db): Promise<Shop> {
  const row = await queryOne<Shop>(
    `SELECT id, name, address, latitude AS lat, longitude AS lng, geofence_m AS "radiusM"
       FROM locations WHERE active ORDER BY created_at LIMIT 1`,
    [],
    db,
  );
  if (!row) throw new Error("no active location");
  // Until the owner sets the shop on the map, the Wallet's coordinates stand in.
  const { CAFE_LATITUDE, CAFE_LONGITUDE } = env();
  if (row.lat === null && CAFE_LATITUDE !== undefined && CAFE_LONGITUDE !== undefined) {
    return { ...row, lat: CAFE_LATITUDE, lng: CAFE_LONGITUDE };
  }
  return row;
}

async function punchesFor(staffId: string, since: string, db: Db): Promise<Punch[]> {
  return query<Punch>(
    `SELECT ${PUNCH_COLUMNS} FROM time_punches p
      WHERE p.staff_id = $1 AND p.at >= $2 AND ${EFFECTIVE}
      ORDER BY p.at, p.created_at`,
    [staffId, since],
    db,
  );
}

export type CrewMate = { staffId: string; who: string; role: StaffRole; startsAt: string; endsAt: string };
export type MyShift = {
  id: string;
  startsAt: string;
  endsAt: string;
  role: StaffRole;
  crew: CrewMate[];
  /** Minutes clocked against this shift; null before it starts. */
  workedMinutes: number | null;
};

export type ClockStatus = {
  state: ClockState;
  next: PunchKind[];
  clockedInAt: string | null;
  breakStartedAt: string | null;
  breakMinutes: 15 | 30 | null;
  breakEndsAt: string | null;
  workedMinutes: number;
  breakTakenMinutes: number;
  /** What "Start break" would set the timer to now. */
  suggestedBreakMinutes: 15 | 30;
  lastPunch: { kind: PunchKind; at: string; geofence: Geofence; distanceM: number | null } | null;
  /** False when off the clock and not on the rota today. */
  canClockIn: boolean;
  shift: MyShift | null;
  shop: { name: string; hasLocation: boolean; radiusM: number };
};

/**
 * The shift that allows a clock-in at `at`: one running then, or one that starts on the same café
 * day (Europe/Dublin). No shift that day, no clock-in (owner's rule, CLK-RF-05).
 */
async function shiftOnDay(staffId: string, at: string, db: Db): Promise<{ id: string } | null> {
  const { CAFE_TIME_ZONE: tz } = env();
  const row = await queryOne<{ id: string }>(
    `SELECT id FROM shifts
      WHERE staff_id = $1
        AND ((starts_at <= $2 AND ends_at > $2)
             OR (starts_at AT TIME ZONE $3)::date = ($2::timestamptz AT TIME ZONE $3)::date)
      ORDER BY (starts_at <= $2 AND ends_at > $2) DESC, abs(extract(epoch FROM starts_at - $2::timestamptz))
      LIMIT 1`,
    [staffId, at, tz],
    db,
  );
  return row ?? null;
}

/** Where one person stands now, with today's (or the next) shift and who is on it (CLK-API-01). */
export async function clockStatus(staffId: string, db: Db = pool()): Promise<ClockStatus> {
  const since = new Date(Date.now() - 36 * 3600_000).toISOString();
  const [punches, place, shifts, rota] = await Promise.all([
    punchesFor(staffId, since, db),
    shop(db),
    myShifts(
      staffId,
      new Date(Date.now() - 12 * 3600_000).toISOString(),
      new Date(Date.now() + 36 * 3600_000).toISOString(),
      db,
    ),
    shiftOnDay(staffId, new Date().toISOString(), db),
  ]);
  const sessions = sessionsFrom(punches);
  const open = sessions.at(-1)?.flags.open ? sessions.at(-1)! : null;
  const last = punches.at(-1) ?? null;
  const state = open ? stateAfter(open.punches.at(-1)?.kind ?? null) : "off";
  const now = Date.now();
  // The shift on now, else the next one today or tomorrow.
  const shift =
    (open?.shiftId ? shifts.find((s) => s.id === open.shiftId) : undefined) ??
    shifts.find((s) => Date.parse(s.endsAt) > now) ??
    null;
  const breakNow = state === "break" ? open!.breaks.at(-1)! : null;
  const breakPunch = breakNow ? [...open!.punches].reverse().find((p) => p.kind === "break_start") : undefined;
  const breakMinutes = (breakPunch?.breakMinutes as 15 | 30 | null | undefined) ?? (breakNow ? 15 : null);
  const taken = open ? open.breaks.filter((b) => b.end).reduce((sum, b) => sum + b.minutes, 0) : 0;
  const shiftMinutes = shift ? (Date.parse(shift.endsAt) - Date.parse(shift.startsAt)) / 60_000 : null;
  return {
    state,
    next: NEXT[state],
    clockedInAt: open?.clockIn ?? null,
    breakStartedAt: breakNow?.start ?? null,
    breakMinutes: breakNow ? breakMinutes : null,
    breakEndsAt:
      breakNow && breakMinutes ? new Date(Date.parse(breakNow.start) + breakMinutes * 60_000).toISOString() : null,
    workedMinutes: open?.workedMinutes ?? 0,
    breakTakenMinutes: taken,
    suggestedBreakMinutes: suggestedBreakMinutes({
      shiftMinutes,
      workedMinutes: open?.workedMinutes ?? 0,
      breakTakenMinutes: taken,
    }),
    lastPunch: last ? { kind: last.kind, at: last.at, geofence: last.geofence, distanceM: last.distanceM } : null,
    // Off the clock with no shift today: the app says why instead of showing "Clock in".
    canClockIn: state !== "off" || rota !== null,
    shift,
    shop: { name: place.name, hasLocation: place.lat !== null, radiusM: place.radiusM },
  };
}

export type PunchInput = {
  staffId: string;
  kind: PunchKind;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  deviceAt?: string | null;
  breakMinutes?: 15 | 30 | null;
  idempotencyKey?: string | null;
};

const OFFLINE_WINDOW_MS = 12 * 3600_000;

/**
 * One tap (CLK-API-02). The person's row is locked so two taps can't both clock in (as INV-08), the
 * transition is checked on the server (CLK-RF-02), and a repeated key returns the same result.
 */
export async function punch(
  input: PunchInput,
): Promise<{ status: ClockStatus; geofence: Geofence; distanceM: number | null }> {
  const result = await withTransaction(async (tx) => {
    const person = await queryOne<{ active: boolean; who: string }>(
      `SELECT s.active, ${STAFF_SHORT_NAME} AS who FROM staff s WHERE s.id = $1 FOR UPDATE`,
      [input.staffId],
      tx,
    );
    if (!person?.active) throw new DomainError("STAFF_NOT_FOUND");

    if (input.idempotencyKey) {
      const seen = await queryOne<{ staffId: string; kind: PunchKind; geofence: Geofence; distanceM: number | null }>(
        `SELECT staff_id AS "staffId", kind, geofence, distance_m AS "distanceM" FROM time_punches WHERE idempotency_key = $1`,
        [input.idempotencyKey],
        tx,
      );
      if (seen) {
        if (seen.staffId !== input.staffId || seen.kind !== input.kind) throw new DomainError("IDEMPOTENCY_CONFLICT");
        return { geofence: seen.geofence, distanceM: seen.distanceM };
      }
    }

    // Every tap carries where it was made (owner's rule): no reading, no record.
    if (typeof input.latitude !== "number" || typeof input.longitude !== "number") {
      throw new DomainError("LOCATION_REQUIRED");
    }

    await closeStale(tx, input.staffId);
    const since = new Date(Date.now() - 36 * 3600_000).toISOString();
    const punches = await punchesFor(input.staffId, since, tx);
    const sessions = sessionsFrom(punches);
    const open = sessions.at(-1)?.flags.open ? sessions.at(-1)! : null;
    const state: ClockState = open ? stateAfter(open.punches.at(-1)?.kind ?? null) : "off";
    if (!NEXT[state].includes(input.kind)) {
      throw new DomainError(
        input.kind === "clock_in"
          ? "ALREADY_CLOCKED_IN"
          : state === "off"
            ? "NOT_CLOCKED_IN"
            : input.kind === "break_start"
              ? "ALREADY_ON_BREAK"
              : "NOT_ON_BREAK",
      );
    }

    // The server's clock, unless the tap waited offline on the phone (CLK-RF-08).
    const now = Date.now();
    let at = new Date(now).toISOString();
    let source: "app" | "offline" = "app";
    if (input.deviceAt) {
      const device = Date.parse(input.deviceAt);
      if (
        Number.isFinite(device) &&
        device <= now + 120_000 &&
        now - device <= OFFLINE_WINDOW_MS &&
        now - device > 120_000
      ) {
        at = new Date(device).toISOString();
        source = "offline";
      }
    }
    const lastAt = punches.at(-1)?.at;
    if (lastAt && Date.parse(at) <= Date.parse(lastAt)) at = new Date(Date.parse(lastAt) + 1000).toISOString();

    const place = await shop(tx);
    const reading =
      typeof input.latitude === "number" && typeof input.longitude === "number"
        ? { lat: input.latitude, lng: input.longitude, accuracyM: input.accuracy ?? null }
        : null;
    const fence = geofenceFor(
      place.lat !== null && place.lng !== null ? { lat: place.lat, lng: place.lng, radiusM: place.radiusM } : null,
      reading,
    );
    // Every punch keeps its reading, breaks included (owner's rule; cleared after the retention period).
    const keepCoordinates = reading !== null;

    let shiftId = open?.shiftId ?? null;
    if (input.kind === "clock_in") {
      const rota = await shiftOnDay(input.staffId, at, tx);
      if (!rota) throw new DomainError("NO_SHIFT_TODAY");
      shiftId = rota.id;
    }

    let breakMinutes: 15 | 30 | null = null;
    if (input.kind === "break_start") {
      const shift = shiftId
        ? await queryOne<{ minutes: number }>(
            `SELECT extract(epoch FROM ends_at - starts_at)::int / 60 AS minutes FROM shifts WHERE id = $1`,
            [shiftId],
            tx,
          )
        : null;
      breakMinutes =
        input.breakMinutes ??
        suggestedBreakMinutes({
          shiftMinutes: shift?.minutes ?? null,
          workedMinutes: open?.workedMinutes ?? 0,
          breakTakenMinutes: open ? open.breaks.reduce((sum, b) => sum + b.minutes, 0) : 0,
        });
    }

    const insert = (kind: PunchKind, key: string | null, when = at) =>
      query(
        `INSERT INTO time_punches (staff_id, location_id, shift_id, kind, at, device_at, source, latitude, longitude,
                                   accuracy_m, distance_m, geofence, break_minutes, created_by, idempotency_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $1, $14)`,
        [
          input.staffId,
          place.id,
          shiftId,
          kind,
          when,
          input.deviceAt ?? null,
          source,
          keepCoordinates ? reading.lat : null,
          keepCoordinates ? reading.lng : null,
          reading?.accuracyM ?? null,
          fence.distanceM,
          fence.geofence,
          kind === "break_start" ? breakMinutes : null,
          key,
        ],
        tx,
      );
    // Clocking out from a break ends the break at the same instant (CLK-RF-01).
    // The clock-out goes 1 ms after, so the order is never a tie.
    if (input.kind === "clock_out" && state === "break") {
      await insert("break_end", null);
      await insert("clock_out", input.idempotencyKey ?? null, new Date(Date.parse(at) + 1).toISOString());
    } else {
      await insert(input.kind, input.idempotencyKey ?? null);
    }

    // Away from the shop: the managers see it in Who's in and Needs you (owner's choice: warn only).
    if (fence.geofence === "outside" && (input.kind === "clock_in" || input.kind === "clock_out")) {
      await logStaffAction(
        {
          staffId: input.staffId,
          area: "clock",
          action: `${person.who} ${input.kind === "clock_in" ? "clocked in" : "clocked out"} ${fence.distanceM} m from the shop`,
        },
        tx,
      );
    }
    return fence;
  });
  return { status: await clockStatus(input.staffId), ...result };
}

/**
 * Closes sessions left open (CLK-RF-09): 4 hours after the shift ends, or 16 hours after clocking
 * in without a shift. The punch is marked "auto" so a manager checks it.
 */
export async function closeStale(db: Db = pool(), staffId?: string): Promise<number> {
  const open = await query<{ staffId: string; kind: PunchKind; at: string; clockIn: string; shiftEnds: string | null }>(
    `SELECT last.staff_id AS "staffId", last.kind, last.at, cin.at AS "clockIn", sh.ends_at AS "shiftEnds"
       FROM (SELECT DISTINCT ON (p.staff_id) p.* FROM time_punches p
              WHERE ${EFFECTIVE} AND ($1::uuid IS NULL OR p.staff_id = $1)
              ORDER BY p.staff_id, p.at DESC, p.created_at DESC) last
       JOIN LATERAL (SELECT p.at, p.shift_id FROM time_punches p
                      WHERE p.staff_id = last.staff_id AND p.kind = 'clock_in' AND ${EFFECTIVE}
                      ORDER BY p.at DESC LIMIT 1) cin ON true
       LEFT JOIN shifts sh ON sh.id = cin.shift_id
      WHERE last.kind <> 'clock_out'`,
    [staffId ?? null],
    db,
  );
  let closed = 0;
  for (const row of open) {
    const deadline = row.shiftEnds ? Date.parse(row.shiftEnds) + 4 * 3600_000 : Date.parse(row.clockIn) + 16 * 3600_000;
    if (Date.now() < deadline) continue;
    const endAt = new Date(
      Math.max(
        Date.parse(row.at) + 1000,
        row.shiftEnds ? Date.parse(row.shiftEnds) : Date.parse(row.clockIn) + 8 * 3600_000,
      ),
    ).toISOString();
    const location = await queryOne<{ id: string; shiftId: string | null }>(
      `SELECT location_id AS id, shift_id AS "shiftId" FROM time_punches WHERE staff_id = $1 ORDER BY at DESC LIMIT 1`,
      [row.staffId],
      db,
    );
    const kinds: PunchKind[] = row.kind === "break_start" ? ["break_end", "clock_out"] : ["clock_out"];
    for (const [index, kind] of kinds.entries()) {
      await query(
        `INSERT INTO time_punches (staff_id, location_id, shift_id, kind, at, source, geofence, created_by)
         VALUES ($1, $2, $3, $4, $5, 'auto', 'unknown', $1)`,
        [row.staffId, location!.id, location!.shiftId, kind, new Date(Date.parse(endAt) + index).toISOString()],
        db,
      );
    }
    closed++;
  }
  return closed;
}

/** Exact coordinates go after the retention period; distance and inside/outside stay (CLK-LOC-05). */
export async function clearOldCoordinates(): Promise<void> {
  await withTransaction(async (tx) => {
    await query(`SELECT set_config('roots.ledger_maintenance', 'on', true)`, [], tx);
    await query(
      `UPDATE time_punches SET latitude = NULL, longitude = NULL
        WHERE latitude IS NOT NULL
          AND at < now() - make_interval(days => (SELECT location_retention_days FROM app_settings LIMIT 1))`,
      [],
      tx,
    );
  });
}

/** One person's shifts between two instants, with who overlaps and the hours clocked (CLK-API-03). */
export async function myShifts(staffId: string, from: string, to: string, db: Db = pool()): Promise<MyShift[]> {
  const shifts = await query<Omit<MyShift, "crew" | "workedMinutes">>(
    `SELECT sh.id, sh.starts_at AS "startsAt", sh.ends_at AS "endsAt", s.role
       FROM shifts sh JOIN staff s ON s.id = sh.staff_id
      WHERE sh.staff_id = $1 AND sh.ends_at > $2 AND sh.starts_at < $3
      ORDER BY sh.starts_at`,
    [staffId, from, to],
    db,
  );
  if (shifts.length === 0) return [];
  const [crew, punches] = await Promise.all([
    query<CrewMate & { shiftId: string }>(
      `SELECT mine.id AS "shiftId", other.staff_id AS "staffId", s.role, other.starts_at AS "startsAt",
              other.ends_at AS "endsAt", ${STAFF_SHORT_NAME} AS who
         FROM shifts mine
         JOIN shifts other ON other.staff_id <> mine.staff_id
                          AND other.starts_at < mine.ends_at AND other.ends_at > mine.starts_at
         JOIN staff s ON s.id = other.staff_id AND s.active
        WHERE mine.id = ANY($1::uuid[])
        ORDER BY other.starts_at, who`,
      [shifts.map((s) => s.id)],
      db,
    ),
    punchesFor(staffId, new Date(Date.parse(from) - 24 * 3600_000).toISOString(), db),
  ]);
  const sessions = sessionsFrom(punches);
  return shifts.map((shift) => {
    const mine = sessions.filter((s) => s.shiftId === shift.id);
    return {
      ...shift,
      crew: crew
        .filter((c) => c.shiftId === shift.id)
        .map((c) => ({ staffId: c.staffId, who: c.who, role: c.role, startsAt: c.startsAt, endsAt: c.endsAt })),
      workedMinutes: mine.length ? mine.reduce((sum, s) => sum + s.workedMinutes, 0) : null,
    };
  });
}

/** The person's own punches, without coordinates (CLK-API-04). */
export async function myPunches(staffId: string, from: string, to: string, db: Db = pool()): Promise<Punch[]> {
  return query<Punch>(
    `SELECT ${PUNCH_COLUMNS} FROM time_punches p
      WHERE p.staff_id = $1 AND p.at >= $2 AND p.at < $3 AND ${EFFECTIVE}
      ORDER BY p.at DESC
      LIMIT 5000`,
    [staffId, from, to],
    db,
  );
}

export type TimesheetRow = Session & {
  who: string;
  role: StaffRole;
  shift: { startsAt: string; endsAt: string } | null;
  late: boolean;
};

/** Every session that starts in the period, newest first (CLK-API-07). */
export async function timesheets(
  input: { from: string; to: string; staffId?: string },
  db: Db = pool(),
): Promise<TimesheetRow[]> {
  await closeStale(db, input.staffId);
  const punches = await query<Punch>(
    `SELECT ${PUNCH_COLUMNS} FROM time_punches p
      WHERE p.at >= $1::timestamptz - interval '1 day' AND p.at < $2::timestamptz + interval '1 day'
        AND ($3::uuid IS NULL OR p.staff_id = $3) AND ${EFFECTIVE}
      ORDER BY p.staff_id, p.at, p.created_at`,
    [input.from, input.to, input.staffId ?? null],
    db,
  );
  const people = await query<{ id: string; who: string; role: StaffRole }>(
    `SELECT s.id, s.role, ${STAFF_SHORT_NAME} AS who FROM staff s`,
    [],
    db,
  );
  const shifts = await query<{ id: string; startsAt: string; endsAt: string }>(
    `SELECT id, starts_at AS "startsAt", ends_at AS "endsAt" FROM shifts
      WHERE starts_at < $2::timestamptz + interval '1 day' AND ends_at > $1::timestamptz - interval '1 day'`,
    [input.from, input.to],
    db,
  );
  const byStaff = new Map<string, Punch[]>();
  for (const p of punches) byStaff.set(p.staffId, [...(byStaff.get(p.staffId) ?? []), p]);
  const rows: TimesheetRow[] = [];
  for (const [staffId, list] of byStaff) {
    const person = people.find((p) => p.id === staffId);
    for (const session of sessionsFrom(list)) {
      if (session.clockIn < input.from || session.clockIn >= input.to) continue;
      const shift = shifts.find((s) => s.id === session.shiftId) ?? null;
      rows.push({
        ...session,
        who: person?.who ?? "Team",
        role: person?.role ?? "barista",
        shift: shift ? { startsAt: shift.startsAt, endsAt: shift.endsAt } : null,
        late: shift ? Date.parse(session.clockIn) > Date.parse(shift.startsAt) + 10 * 60_000 : false,
      });
    }
  }
  return rows.sort((a, b) => b.clockIn.localeCompare(a.clockIn));
}

export type WhoIsIn = {
  staffId: string;
  who: string;
  role: StaffRole;
  state: ClockState | "late";
  since: string | null;
  geofence: Geofence | null;
  distanceM: number | null;
  shift: { startsAt: string; endsAt: string } | null;
};

/** Who is working, on a break or late right now (CLK-RF-50). */
export async function whoIsIn(db: Db = pool()): Promise<WhoIsIn[]> {
  await closeStale(db);
  const { CAFE_TIME_ZONE: tz } = env();
  const rows = await query<{
    staffId: string;
    who: string;
    role: StaffRole;
    kind: PunchKind | null;
    at: string | null;
    clockIn: string | null;
    geofence: Geofence | null;
    distanceM: number | null;
    shiftStarts: string | null;
    shiftEnds: string | null;
  }>(
    `SELECT s.id AS "staffId", s.role, ${STAFF_SHORT_NAME} AS who,
            last.kind, last.at, cin.at AS "clockIn", cin.geofence, cin.distance_m AS "distanceM",
            today.starts_at AS "shiftStarts", today.ends_at AS "shiftEnds"
       FROM staff s
       LEFT JOIN LATERAL (SELECT p.kind, p.at FROM time_punches p WHERE p.staff_id = s.id AND ${EFFECTIVE}
                           ORDER BY p.at DESC, p.created_at DESC LIMIT 1) last ON true
       LEFT JOIN LATERAL (SELECT p.at, p.geofence, p.distance_m FROM time_punches p
                           WHERE p.staff_id = s.id AND p.kind = 'clock_in' AND ${EFFECTIVE}
                           ORDER BY p.at DESC LIMIT 1) cin ON true
       LEFT JOIN LATERAL (SELECT sh.starts_at, sh.ends_at FROM shifts sh
                           WHERE sh.staff_id = s.id AND sh.ends_at > now()
                             AND (sh.starts_at AT TIME ZONE $1)::date = (now() AT TIME ZONE $1)::date
                           ORDER BY sh.starts_at LIMIT 1) today ON true
      WHERE s.active`,
    [tz],
    db,
  );
  const out: WhoIsIn[] = [];
  for (const row of rows) {
    const state = stateAfter(row.kind);
    const shift = row.shiftStarts && row.shiftEnds ? { startsAt: row.shiftStarts, endsAt: row.shiftEnds } : null;
    if (state !== "off") {
      out.push({ ...pick(row), state, since: state === "break" ? row.at : row.clockIn, shift });
    } else if (shift && Date.parse(shift.startsAt) + 10 * 60_000 < Date.now()) {
      out.push({ ...pick(row), state: "late", since: shift.startsAt, geofence: null, distanceM: null, shift });
    }
  }
  const order = { working: 0, break: 1, late: 2, off: 3 } as const;
  return out.sort((a, b) => order[a.state] - order[b.state] || a.who.localeCompare(b.who));

  function pick(row: (typeof rows)[number]) {
    return { staffId: row.staffId, who: row.who, role: row.role, geofence: row.geofence, distanceM: row.distanceM };
  }
}

export type FixInput =
  | { action: "add"; staffId: string; kind: PunchKind; at: string; reason: string; managerId: string }
  | { action: "change"; punchId: string; at: string; reason: string; managerId: string }
  | { action: "remove"; punchId: string; reason: string; managerId: string };

/** A manager's fix (CLK-RF-10): always a new row, with the reason and in the team log. */
export async function fixPunch(input: FixInput): Promise<void> {
  await withTransaction(async (tx) => {
    const original =
      input.action === "add"
        ? null
        : await queryOne<{
            id: string;
            staffId: string;
            kind: PunchKind;
            at: string;
            locationId: string;
            shiftId: string | null;
          }>(
            `SELECT p.id, p.staff_id AS "staffId", p.kind, p.at, p.location_id AS "locationId", p.shift_id AS "shiftId"
               FROM time_punches p WHERE p.id = $1 AND ${EFFECTIVE}`,
            [input.punchId],
            tx,
          );
    if (input.action !== "add" && !original) throw new DomainError("PUNCH_NOT_FOUND");
    const staffId = input.action === "add" ? input.staffId : original!.staffId;
    const person = await queryOne<{ who: string }>(
      `SELECT ${STAFF_SHORT_NAME} AS who FROM staff s WHERE s.id = $1`,
      [staffId],
      tx,
    );
    if (!person) throw new DomainError("STAFF_NOT_FOUND");
    const at = input.action === "remove" ? original!.at : input.at;
    if (Date.parse(at) > Date.now() + 60_000) throw new DomainError("PUNCH_IN_FUTURE");
    const place = input.action === "add" ? await shop(tx) : null;
    const kind = input.action === "add" ? input.kind : original!.kind;
    const shiftId =
      input.action === "add"
        ? ((
            await queryOne<{ id: string }>(
              `SELECT id FROM shifts WHERE staff_id = $1 AND starts_at - interval '2 hours' <= $2 AND ends_at + interval '4 hours' >= $2
                ORDER BY starts_at LIMIT 1`,
              [staffId, at],
              tx,
            )
          )?.id ?? null)
        : original!.shiftId;
    await query(
      `INSERT INTO time_punches (staff_id, location_id, shift_id, kind, at, source, geofence, replaces_id, voids, reason, created_by)
       VALUES ($1, $2, $3, $4, $5, 'manager', 'unknown', $6, $7, $8, $9)`,
      [
        staffId,
        place?.id ?? original!.locationId,
        shiftId,
        kind,
        at,
        input.action === "add" ? null : original!.id,
        input.action === "remove",
        input.reason.trim(),
        input.managerId,
      ],
      tx,
    );
    const words = { clock_in: "clock-in", break_start: "break start", break_end: "break end", clock_out: "clock-out" }[
      kind
    ];
    const verb = { add: "Added a", change: "Changed a", remove: "Removed a" }[input.action];
    await logStaffAction(
      {
        staffId: input.managerId,
        area: "clock",
        action: `${verb} ${words} for ${person.who}`,
        detail: input.reason.trim(),
      },
      tx,
    );
  });
}

// --- Calendar feed ----------------------------------------------------------------------------

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** A new secret link; the old one stops working (CLK-RF-41, CLK-RF-43). The token is shown once. */
export async function resetCalendarFeed(staffId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await withTransaction(async (tx: Tx) => {
    await query(
      `UPDATE calendar_feeds SET revoked_at = now() WHERE staff_id = $1 AND revoked_at IS NULL`,
      [staffId],
      tx,
    );
    await query(`INSERT INTO calendar_feeds (staff_id, token_hash) VALUES ($1, $2)`, [staffId, hashToken(token)], tx);
  });
  return token;
}

/** The shifts behind a feed link, or null when the link is unknown, reset or the person left. */
export async function calendarFeed(
  token: string,
  db: Db = pool(),
): Promise<{ shop: { name: string; address: string }; shifts: CalendarShift[] } | null> {
  if (!/^[\w-]{43}$/.test(token)) return null;
  const feed = await queryOne<{ staffId: string }>(
    `SELECT f.staff_id AS "staffId" FROM calendar_feeds f JOIN staff s ON s.id = f.staff_id AND s.active
      WHERE f.token_hash = $1 AND f.revoked_at IS NULL`,
    [hashToken(token)],
    db,
  );
  if (!feed) return null;
  const [place, shifts] = await Promise.all([
    shop(db),
    query<CalendarShift>(
      `SELECT sh.id, sh.starts_at AS "startsAt", sh.ends_at AS "endsAt", s.role, sh.created_at AS "updatedAt"
         FROM shifts sh JOIN staff s ON s.id = sh.staff_id
        WHERE sh.staff_id = $1 AND sh.ends_at > now() - interval '30 days' AND sh.starts_at < now() + interval '90 days'
        ORDER BY sh.starts_at`,
      [feed.staffId],
      db,
    ),
  ]);
  // "Roots" in the title, "Drury Street, 30 Drury Street, Dublin" as the place.
  const brand = await queryOne<{ name: string }>(`SELECT shop_name AS name FROM app_settings LIMIT 1`, [], db);
  return {
    shop: {
      name: brand?.name ?? "Roots",
      address: [place.name, place.address].filter((part) => part && part !== brand?.name).join(", "),
    },
    shifts,
  };
}

/** For the panel: the shop on the map and its radius (owner). */
export async function shopLocation(db: Db = pool()) {
  const place = await shop(db);
  return { name: place.name, latitude: place.lat, longitude: place.lng, radiusM: place.radiusM };
}

export async function setShopLocation(input: {
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  staffId: string;
}) {
  await withTransaction(async (tx) => {
    await query(
      `UPDATE locations SET latitude = $1, longitude = $2, geofence_m = $3
        WHERE id = (SELECT id FROM locations WHERE active ORDER BY created_at LIMIT 1)`,
      [input.latitude, input.longitude, input.radiusM],
      tx,
    );
    await logStaffAction(
      { staffId: input.staffId, area: "settings", action: "Changed where the shop is for the time clock" },
      tx,
    );
  });
}

/** For Overview "Needs you": away from the shop, missed breaks and automatic clock-outs today. */
export async function clockAlertsToday(db: Db = pool()): Promise<{ title: string; detail: string }[]> {
  const { CAFE_TIME_ZONE: tz } = env();
  const start = await queryOne<{ at: string }>(
    `SELECT ((now() AT TIME ZONE $1)::date::timestamp AT TIME ZONE $1) AS at`,
    [tz],
    db,
  );
  const rows = await timesheets({ from: start!.at, to: new Date(Date.now() + 60_000).toISOString() }, db);
  const alerts: { title: string; detail: string }[] = [];
  const names = (list: TimesheetRow[]) => [...new Set(list.map((r) => r.who))].slice(0, 3).join(", ");
  const away = rows.filter((r) => r.flags.outside);
  if (away.length) {
    alerts.push({
      title: away.length === 1 ? "1 clock-in away from the shop" : `${away.length} clock-ins away from the shop`,
      detail: names(away),
    });
  }
  const noBreak = rows.filter((r) => r.flags.missedBreak);
  if (noBreak.length) alerts.push({ title: "No break after 4½ hours", detail: names(noBreak) });
  const auto = rows.filter((r) => r.flags.auto);
  if (auto.length) alerts.push({ title: "Clocked out automatically", detail: `${names(auto)}. Check the hours.` });
  return alerts;
}

// --- Toast POS (read only) ------------------------------------------------------------------

export type ToastLink = { staffId: string; who: string; role: StaffRole; toastEmployeeGuid: string | null };

export async function toastLinks(db: Db = pool()): Promise<ToastLink[]> {
  return query<ToastLink>(
    `SELECT s.id AS "staffId", s.role, ${STAFF_SHORT_NAME} AS who, s.toast_employee_guid AS "toastEmployeeGuid"
       FROM staff s WHERE s.active ORDER BY s.name NULLS LAST`,
    [],
    db,
  );
}

/** Links one person to their Toast employee, or unlinks them (null). Owners only, logged. */
export async function linkToast(input: { staffId: string; employeeGuid: string | null; by: string }): Promise<void> {
  await withTransaction(async (tx) => {
    const person = await queryOne<{ who: string }>(
      `SELECT ${STAFF_SHORT_NAME} AS who FROM staff s WHERE s.id = $1`,
      [input.staffId],
      tx,
    );
    if (!person) throw new DomainError("STAFF_NOT_FOUND");
    if (input.employeeGuid) {
      // One Toast employee belongs to one person: a new link moves it.
      await query(
        `UPDATE staff SET toast_employee_guid = NULL WHERE toast_employee_guid = $1 AND id <> $2`,
        [input.employeeGuid, input.staffId],
        tx,
      );
    }
    await query(`UPDATE staff SET toast_employee_guid = $1 WHERE id = $2`, [input.employeeGuid, input.staffId], tx);
    await logStaffAction(
      {
        staffId: input.by,
        area: "clock",
        action: input.employeeGuid ? `Linked ${person.who} to Toast POS` : `Unlinked ${person.who} from Toast POS`,
      },
      tx,
    );
  });
}

/**
 * Toast POS minutes per session, matched by person and café day, so the panel and the CSV show both
 * clocks side by side. Entries for people with no link are left out.
 */
export function toastMinutesFor(
  sessions: TimesheetRow[],
  entries: { employeeGuid: string; inDate: string; minutes: number }[],
  links: ToastLink[],
  timeZone: string,
): Map<TimesheetRow, number> {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const staffOf = new Map(links.filter((l) => l.toastEmployeeGuid).map((l) => [l.toastEmployeeGuid!, l.staffId]));
  const byDay = new Map<string, number>();
  for (const entry of entries) {
    const staffId = staffOf.get(entry.employeeGuid);
    if (!staffId) continue;
    const key = `${staffId}|${day.format(new Date(entry.inDate))}`;
    byDay.set(key, (byDay.get(key) ?? 0) + entry.minutes);
  }
  const out = new Map<TimesheetRow, number>();
  const used = new Set<string>();
  for (const session of sessions) {
    const key = `${session.staffId}|${day.format(new Date(session.clockIn))}`;
    // Two sessions on one day: the Toast total goes on the first one only.
    if (byDay.has(key) && !used.has(key)) {
      out.set(session, byDay.get(key)!);
      used.add(key);
    }
  }
  return out;
}

/** Timesheets with the Toast POS minutes next to each day, when Toast is set up (never fails on Toast). */
export async function timesheetsWithToast(
  input: { from: string; to: string; staffId?: string },
  toast: {
    configured: boolean;
    entries: (from: Date, to: Date) => Promise<{ employeeGuid: string; inDate: string; minutes: number }[]>;
  },
): Promise<{ sessions: (TimesheetRow & { toastMinutes: number | null })[]; toast: "off" | "on" | "error" }> {
  const sessions = await timesheets(input);
  if (!toast.configured) return { sessions: sessions.map((s) => ({ ...s, toastMinutes: null })), toast: "off" };
  try {
    const [entries, links] = await Promise.all([toast.entries(new Date(input.from), new Date(input.to)), toastLinks()]);
    const minutes = toastMinutesFor(sessions, entries, links, env().CAFE_TIME_ZONE);
    return { sessions: sessions.map((s) => ({ ...s, toastMinutes: minutes.get(s) ?? null })), toast: "on" };
  } catch (error) {
    console.error("[toast] time entries", error);
    return { sessions: sessions.map((s) => ({ ...s, toastMinutes: null })), toast: "error" };
  }
}
