import "server-only";
import type { Promotion } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, pool, query, queryOne } from "../db";

const COLUMNS = "id, title, message, starts_at, ends_at, active, created_at";

/** API-C10: active and inside their window, at most 10. */
export async function activePromotions(db: Db = pool()): Promise<Promotion[]> {
  return query<Promotion>(
    `SELECT ${COLUMNS} FROM promotions
      WHERE active
        AND (starts_at IS NULL OR starts_at <= now())
        AND (ends_at IS NULL OR ends_at > now())
      ORDER BY created_at DESC
      LIMIT 10`,
    [],
    db,
  );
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
};

/** API-S11. */
export async function createPromotion(input: NewPromotion, staffId: string): Promise<Promotion> {
  const row = await queryOne<Promotion>(
    `INSERT INTO promotions (title, message, starts_at, ends_at, active, created_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${COLUMNS}`,
    [input.title, input.message, input.startsAt ?? null, input.endsAt ?? null, input.active, staffId],
  );
  if (!row) throw new Error("promotion insert returned nothing");
  return row;
}

/** API-S12: pause or resume. */
export async function setPromotionActive(id: string, active: boolean): Promise<Promotion> {
  const row = await queryOne<Promotion>(`UPDATE promotions SET active = $2 WHERE id = $1 RETURNING ${COLUMNS}`, [
    id,
    active,
  ]);
  if (!row) throw new DomainError("PROMOTION_NOT_FOUND");
  return row;
}
