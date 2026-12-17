import "server-only";
import { randomUUID } from "node:crypto";
import type { LoyaltyEventType } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Tx, query } from "../db";
import { enqueueWalletSync } from "../wallet-queue";
import { type MemberRow, type RawBalance, rawBalances } from "./members";

export type NewEvent = {
  programId: string;
  eventType: LoyaltyEventType;
  delta: number;
  note: string;
  /** Purchases: items bought. `delta` can be more when an "Extra stamps" offer applied. */
  items?: number;
  promotionId?: string | null;
};

type ExistingEvent = {
  idempotency_key: string;
  member_id: string;
  event_type: LoyaltyEventType;
  stamps_delta: number;
  program_id: string;
  items: number | null;
};

/**
 * INV-07. With a key, each row gets `{key}:{program_id}`.
 * - Every row already there with the same member, type, delta and program: a replay. Nothing is written.
 * - Anything else already there under those keys: IDEMPOTENCY_CONFLICT.
 */
async function detectReplay(
  tx: Tx,
  member: MemberRow,
  events: NewEvent[],
  key: string,
): Promise<ExistingEvent[] | null> {
  // Look the key up under every program, so reusing it with a different set of items is a conflict.
  // Equality lookups keep this on the unique index.
  const existing = await query<ExistingEvent>(
    `SELECT idempotency_key, member_id, event_type, stamps_delta, program_id, items
       FROM loyalty_events
      WHERE idempotency_key IN (SELECT $1 || ':' || id FROM loyalty_programs)`,
    [key],
    tx,
  );
  if (existing.length === 0) return null;

  const sameSet =
    existing.length === events.length &&
    events.every((event) =>
      existing.some(
        (row) =>
          row.idempotency_key === `${key}:${event.programId}` &&
          row.member_id === member.id &&
          row.event_type === event.eventType &&
          // A sale is the same sale when the items match: an offer may have ended before the retry.
          (row.items !== null && event.items !== undefined
            ? row.items === event.items
            : row.stamps_delta === event.delta) &&
          row.program_id === event.programId,
      ),
    );
  if (!sameSet) throw new DomainError("IDEMPOTENCY_CONFLICT");
  return existing;
}

export type WriteResult = {
  replayed: boolean;
  /** Balances under the lock, before this write. For a replay, the current balances. */
  before: Map<string, RawBalance>;
  /** Stamps per program as written: the original ones for a replay. */
  deltas: Map<string, number>;
};

/**
 * The single path for writing stamps. Call it inside a transaction, after `lockMemberByCode`.
 * `validate` sees the balances under the lock (INV-04) and runs only for new operations,
 * so a replayed redemption answers with the current balance instead of failing.
 */
export async function writeStampEvents(
  tx: Tx,
  member: MemberRow,
  events: NewEvent[],
  options: {
    staffId: string | null;
    idempotencyKey?: string;
    validate?: (balances: Map<string, RawBalance>) => void;
  },
): Promise<WriteResult> {
  const before = (await rawBalances([member.id], tx)).get(member.id) ?? new Map<string, RawBalance>();

  const replay = options.idempotencyKey ? await detectReplay(tx, member, events, options.idempotencyKey) : null;
  if (replay) {
    return { replayed: true, before, deltas: new Map(replay.map((row) => [row.program_id, row.stamps_delta])) };
  }

  options.validate?.(before);

  const keys = events.map((event) =>
    options.idempotencyKey ? `${options.idempotencyKey}:${event.programId}` : randomUUID(),
  );
  const inserted = await query<{ id: string }>(
    `INSERT INTO loyalty_events
       (member_id, staff_id, program_id, event_type, stamps_delta, note, idempotency_key, items, promotion_id)
     SELECT $1, $2, program_id, event_type, stamps_delta, note, idempotency_key, items, promotion_id
       FROM unnest($3::text[], $4::text[], $5::int[], $6::text[], $7::text[], $8::int[], $9::uuid[])
         AS e(program_id, event_type, stamps_delta, note, idempotency_key, items, promotion_id)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id`,
    [
      member.id,
      options.staffId,
      events.map((event) => event.programId),
      events.map((event) => event.eventType),
      events.map((event) => event.delta),
      events.map((event) => event.note),
      keys,
      events.map((event) => event.items ?? null),
      events.map((event) => event.promotionId ?? null),
    ],
    tx,
  );
  // Another card took the same key between our check and the insert.
  if (inserted.length !== events.length) throw new DomainError("IDEMPOTENCY_CONFLICT");

  // INV-09: the Wallet update is queued in the same transaction as the stamps.
  await enqueueWalletSync(tx, member.id);
  return { replayed: false, before, deltas: new Map(events.map((event) => [event.programId, event.delta])) };
}
