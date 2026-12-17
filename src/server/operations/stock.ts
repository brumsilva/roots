import "server-only";
import { DomainError } from "../api-errors";
import { type Db, type Tx, pool, query, queryOne, withTransaction } from "../db";
import { logStaffAction } from "./team-log";

// Stock works like the stamps: the level is the sum of movements, and nothing is edited
// (design-handoff/04-regras-e-api.md). A count records the difference from the books.

export type StockItem = {
  id: string;
  name: string;
  unit: string;
  category: string;
  minimum: number;
  level: number;
  lastCountedAt: string | null;
  /** Open orders not yet delivered. */
  onOrder: number;
};

export const COUNT_REASONS = {
  waste: "Waste or spoiled",
  unrecorded: "Used but not recorded",
  delivery: "Delivery not logged yet",
} as const;
export type CountReason = keyof typeof COUNT_REASONS;

export const DELIVERY_NOTES = {
  supplier: "Tell the supplier",
  next: "Coming in the next delivery",
  extra: "We ordered too many",
} as const;
export type DeliveryNote = keyof typeof DELIVERY_NOTES;

const ITEMS = `
  SELECT i.id, i.name, i.unit, i.category, i.minimum,
         COALESCE((SELECT SUM(m.delta) FROM stock_movements m WHERE m.item_id = i.id), 0)::int AS level,
         (SELECT max(m.created_at) FROM stock_movements m WHERE m.item_id = i.id AND m.kind = 'count') AS "lastCountedAt",
         COALESCE((SELECT SUM(o.quantity) FROM stock_orders o WHERE o.item_id = i.id AND o.received_at IS NULL), 0)::int AS "onOrder"
    FROM stock_items i
   WHERE i.active`;

export async function stockItems(db: Db = pool()): Promise<StockItem[]> {
  return query<StockItem>(`${ITEMS} ORDER BY i.position, i.name`, [], db);
}

async function lockItems(tx: Tx, ids: string[]): Promise<Map<string, StockItem>> {
  // Lock in a stable order so two counts at once can't deadlock.
  await query(`SELECT id FROM stock_items WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`, [ids], tx);
  const rows = await query<StockItem>(`${ITEMS} AND i.id = ANY($1::uuid[])`, [ids], tx);
  if (rows.length !== new Set(ids).size) throw new DomainError("STOCK_ITEM_NOT_FOUND");
  return new Map(rows.map((row) => [row.id, row]));
}

type MovementInput = {
  itemId: string;
  kind: "count" | "delivery" | "waste" | "unrecorded" | "correction";
  delta: number;
  counted?: number | null;
  note?: string | null;
};

/** Inserts with `{key}:{item}` (like INV-07). Returns false when the same key already went in. */
async function insertMovement(tx: Tx, movement: MovementInput, staffId: string, key: string | undefined) {
  const row = await queryOne<{ id: string }>(
    `INSERT INTO stock_movements (item_id, kind, delta, counted, note, staff_id, idempotency_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (idempotency_key) DO NOTHING
     RETURNING id`,
    [
      movement.itemId,
      movement.kind,
      movement.delta,
      movement.counted ?? null,
      movement.note ?? null,
      staffId,
      key ? `${key}:${movement.itemId}` : null,
    ],
    tx,
  );
  if (row) return true;
  const existing = await queryOne<{ item_id: string; kind: string; staff_id: string }>(
    `SELECT item_id, kind, staff_id FROM stock_movements WHERE idempotency_key = $1`,
    [`${key}:${movement.itemId}`],
    tx,
  );
  if (!existing || existing.kind !== movement.kind || existing.staff_id !== staffId) {
    throw new DomainError("IDEMPOTENCY_CONFLICT");
  }
  return false;
}

/** BalcaoEstoque. One count row per item, even when nothing changed: it dates the last count. */
export async function recordCount(input: {
  counts: { itemId: string; counted: number }[];
  reason: CountReason;
  staffId: string;
  idempotencyKey?: string;
}): Promise<{ items: StockItem[]; replayed: boolean; menuChanged: boolean }> {
  return withTransaction(async (tx) => {
    const items = await lockItems(
      tx,
      input.counts.map((c) => c.itemId),
    );
    let replayed = false;
    const changed: string[] = [];
    for (const count of input.counts) {
      const item = items.get(count.itemId)!;
      const delta = count.counted - item.level;
      const inserted = await insertMovement(
        tx,
        {
          itemId: item.id,
          kind: "count",
          delta,
          counted: count.counted,
          note: delta ? COUNT_REASONS[input.reason] : null,
        },
        input.staffId,
        input.idempotencyKey,
      );
      if (!inserted) replayed = true;
      else if (delta) changed.push(`${item.name} ${delta > 0 ? "+" : "−"}${Math.abs(delta)}`);
    }
    // "When an ingredient runs out, the product leaves the menu by itself" (PainelProdutos).
    const empty = input.counts.filter((count) => count.counted === 0).map((count) => count.itemId);
    const soldOut = empty.length
      ? await query<{ name: string }>(
          `UPDATE products SET sold_out = true, updated_by = $2
            WHERE NOT sold_out AND id IN (SELECT product_id FROM product_recipes WHERE item_id = ANY($1::uuid[]))
            RETURNING name`,
          [empty, input.staffId],
          tx,
        )
      : [];
    if (soldOut.length) {
      await logStaffAction(
        {
          staffId: input.staffId,
          area: "menu",
          action: `Marked ${soldOut.map((p) => p.name).join(", ")} as sold out`,
          detail: "An ingredient ran out in the stock count.",
        },
        tx,
      );
    }
    if (!replayed) {
      await logStaffAction(
        {
          staffId: input.staffId,
          area: "stock",
          action: `Counted ${input.counts.length} item${input.counts.length === 1 ? "" : "s"}`,
          detail: changed.length ? `${changed.join(", ")}. ${COUNT_REASONS[input.reason]}.` : "All as expected.",
        },
        tx,
      );
    }
    return { items: await stockItems(tx), replayed, menuChanged: soldOut.length > 0 };
  });
}

/** BalcaoEntrega. Adds what arrived and closes the open orders for those items. */
export async function recordDelivery(input: {
  items: { itemId: string; quantity: number }[];
  note?: DeliveryNote | null;
  staffId: string;
  idempotencyKey?: string;
}): Promise<{ items: StockItem[]; replayed: boolean }> {
  return withTransaction(async (tx) => {
    const items = await lockItems(
      tx,
      input.items.map((i) => i.itemId),
    );
    let replayed = false;
    const lines: string[] = [];
    const short: string[] = [];
    for (const line of input.items) {
      const item = items.get(line.itemId)!;
      if (line.quantity > 0) {
        const inserted = await insertMovement(
          tx,
          {
            itemId: item.id,
            kind: "delivery",
            delta: line.quantity,
            note: input.note ? DELIVERY_NOTES[input.note] : null,
          },
          input.staffId,
          input.idempotencyKey,
        );
        if (!inserted) {
          replayed = true;
          continue;
        }
        lines.push(`${item.name} +${line.quantity}`);
      }
      if (item.onOrder > line.quantity) short.push(`${item.name} ${item.onOrder - line.quantity} short`);
      await query(
        `UPDATE stock_orders SET received_at = now() WHERE item_id = $1 AND received_at IS NULL`,
        [item.id],
        tx,
      );
    }
    if (!replayed && (lines.length || short.length)) {
      await logStaffAction(
        {
          staffId: input.staffId,
          area: "stock",
          action: "Logged a delivery",
          detail: [lines.join(", "), short.join(", "), input.note ? DELIVERY_NOTES[input.note] : ""]
            .filter(Boolean)
            .join(". "),
        },
        tx,
      );
    }
    return { items: await stockItems(tx), replayed };
  });
}

/** PainelEstoque "Mark as ordered" (managers). */
export async function orderStock(input: { itemId: string; quantity: number; staffId: string }): Promise<StockItem> {
  return withTransaction(async (tx) => {
    const item = (await lockItems(tx, [input.itemId])).get(input.itemId)!;
    await query(
      `INSERT INTO stock_orders (item_id, quantity, ordered_by) VALUES ($1, $2, $3)`,
      [item.id, input.quantity, input.staffId],
      tx,
    );
    await logStaffAction(
      { staffId: input.staffId, area: "stock", action: `Ordered ${input.quantity} ${item.unit} of ${item.name}` },
      tx,
    );
    return (await lockItems(tx, [input.itemId])).get(input.itemId)!;
  });
}

export type StockInsight = StockItem & {
  /** Average used per day over the last 14 days (waste, unrecorded use and counts that came up short). */
  perDay: number;
  /** Days until it runs out at that pace; null when nothing was used. */
  daysLeft: number | null;
  /** Suggested order: back to twice the minimum, when it is under the minimum and not on order. */
  suggested: number;
};

/** PainelEstoque. */
export async function stockInsights(db: Db = pool()): Promise<StockInsight[]> {
  const [items, usage] = await Promise.all([
    stockItems(db),
    query<{ item_id: string; used: number }>(
      `SELECT item_id, -SUM(delta)::int AS used FROM stock_movements
        WHERE delta < 0 AND created_at > now() - interval '14 days' GROUP BY item_id`,
      [],
      db,
    ),
  ]);
  const used = new Map(usage.map((u) => [u.item_id, u.used]));
  return items.map((item) => {
    const perDay = (used.get(item.id) ?? 0) / 14;
    const level = Math.max(0, item.level);
    return {
      ...item,
      perDay,
      daysLeft: perDay > 0 ? Math.floor(level / perDay) : null,
      suggested: item.onOrder === 0 && level < item.minimum ? item.minimum * 2 - level : 0,
    };
  });
}

export type Movement = {
  id: string;
  item: string;
  kind: string;
  delta: number;
  who: string;
  at: string;
  note: string | null;
};

/** "Latest changes" on PainelEstoque. */
export async function latestMovements(limit = 8, db: Db = pool()): Promise<Movement[]> {
  return query<Movement>(
    `SELECT m.id, i.name AS item, m.kind, m.delta, m.note, m.created_at AS at,
            COALESCE(NULLIF(split_part(btrim(s.name), ' ', 1), ''), 'Team') AS who
       FROM stock_movements m JOIN stock_items i ON i.id = m.item_id JOIN staff s ON s.id = m.staff_id
      WHERE m.delta <> 0
      ORDER BY m.created_at DESC LIMIT $1`,
    [limit],
    db,
  );
}

/** "Mark as ordered" for the suggested order (managers). */
export async function orderSuggested(lines: { itemId: string; quantity: number }[], staffId: string) {
  for (const line of lines) await orderStock({ ...line, staffId });
  return stockInsights();
}
