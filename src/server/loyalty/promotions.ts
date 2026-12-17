import "server-only";
import type { OfferKind, Promotion } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, type Tx, pool, query, queryOne, withTransaction } from "../db";
import { env } from "../env";
import { logStaffAction } from "../operations/team-log";

const COLUMNS = `id, title, message, starts_at, ends_at, active, created_at, kind, program_ids, days,
  to_char(start_time, 'HH24:MI') AS start_time, to_char(end_time, 'HH24:MI') AS end_time, daily_limit, multiplier`;

/** Running now: inside its dates, on today's weekday and inside its hours, in the café's time zone. */
const RUNNING = `active
  AND (starts_at IS NULL OR starts_at <= now())
  AND (ends_at IS NULL OR ends_at > now())
  AND (cardinality(days) = 0 OR extract(isodow FROM now() AT TIME ZONE $1)::smallint = ANY (days))
  AND (start_time IS NULL OR (now() AT TIME ZONE $1)::time >= start_time)
  AND (end_time IS NULL OR (now() AT TIME ZONE $1)::time < end_time)`;

/** API-C10: running now, at most 10 ("It shows in the app while it’s running"). */
export async function activePromotions(db: Db = pool()): Promise<Promotion[]> {
  return query<Promotion>(
    `SELECT ${COLUMNS} FROM promotions WHERE ${RUNNING} ORDER BY created_at DESC LIMIT 10`,
    [env().CAFE_TIME_ZONE],
    db,
  );
}

export type StampOffer = { id: string; title: string; multiplier: number; daily_limit: number | null };

/** The "Extra stamps" offer for this card right now. Two at once don't add up: the biggest wins. */
export async function stampOfferNow(tx: Tx, programId: string): Promise<StampOffer | null> {
  const row = await queryOne<StampOffer>(
    `SELECT id, title, multiplier, daily_limit FROM promotions
      WHERE kind = 'stamps' AND (cardinality(program_ids) = 0 OR $2 = ANY (program_ids)) AND ${RUNNING}
      ORDER BY multiplier DESC, daily_limit DESC NULLS FIRST, created_at
      LIMIT 1`,
    [env().CAFE_TIME_ZONE, programId],
    tx,
  );
  return row ?? null;
}

/** How many of these items still get the offer today under its per-person limit. */
export async function bonusItemsFor(tx: Tx, offer: StampOffer, memberId: string, quantity: number): Promise<number> {
  if (offer.daily_limit === null) return quantity;
  const used = await queryOne<{ n: number }>(
    `SELECT COALESCE(SUM(items), 0)::int AS n FROM loyalty_events
      WHERE promotion_id = $1 AND member_id = $2 AND event_type = 'purchase'
        AND (created_at AT TIME ZONE $3)::date = (now() AT TIME ZONE $3)::date`,
    [offer.id, memberId, env().CAFE_TIME_ZONE],
    tx,
  );
  return Math.max(0, Math.min(quantity, offer.daily_limit - (used?.n ?? 0)));
}

/** API-S10: up to 100, newest first. */
export async function listPromotions(db: Db = pool()): Promise<Promotion[]> {
  return query<Promotion>(`SELECT ${COLUMNS} FROM promotions ORDER BY created_at DESC LIMIT 100`, [], db);
}

export type NewPromotion = {
  title: string;
  message: string;
  startsAt?: string | null;
  endsAt?: string | null;
  active: boolean;
  kind?: OfferKind;
  programs?: string[];
  days?: number[];
  startTime?: string | null;
  endTime?: string | null;
  dailyLimit?: number | null;
};

/** API-S11, with the offer rules from PainelPromocao (all optional, AG-06). */
export async function createPromotion(input: NewPromotion, staffId: string): Promise<Promotion> {
  return withTransaction(async (tx) => {
    if (input.programs?.length) {
      const known = await query<{ id: string }>(
        `SELECT id FROM loyalty_programs WHERE id = ANY($1::text[])`,
        [input.programs],
        tx,
      );
      if (known.length !== new Set(input.programs).size) throw new DomainError("UNKNOWN_PROGRAM");
    }
    const row = await queryOne<Promotion>(
      `INSERT INTO promotions (title, message, starts_at, ends_at, active, created_by, kind, program_ids, days, start_time, end_time, daily_limit)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING ${COLUMNS}`,
      [
        input.title,
        input.message,
        input.startsAt ?? null,
        input.endsAt ?? null,
        input.active,
        staffId,
        input.kind ?? "message",
        input.programs ?? [],
        input.days ?? [],
        input.startTime ?? null,
        input.endTime ?? null,
        input.dailyLimit ?? null,
      ],
      tx,
    );
    if (!row) throw new Error("promotion insert returned nothing");
    await logStaffAction({ staffId, area: "offers", action: `Added the offer “${input.title}”` }, tx);
    return row;
  });
}

/** API-S12: pause or resume. `staffId` is optional for older callers; with it, the change is logged. */
export async function setPromotionActive(id: string, active: boolean, staffId?: string): Promise<Promotion> {
  return withTransaction(async (tx) => {
    const row = await queryOne<Promotion>(
      `UPDATE promotions SET active = $2 WHERE id = $1 RETURNING ${COLUMNS}`,
      [id, active],
      tx,
    );
    if (!row) throw new DomainError("PROMOTION_NOT_FOUND");
    if (staffId) {
      await logStaffAction(
        { staffId, area: "offers", action: `${active ? "Resumed" : "Paused"} the offer “${row.title}”` },
        tx,
      );
    }
    return row;
  });
}
