import "server-only";
import { apnsConfig } from "../apns";
import { type Db, pool, query, queryOne, withTransaction } from "../db";
import { env } from "../env";
import { toastConfig } from "../toast";
import { walletAvailability } from "../wallet";
import { logStaffAction } from "./team-log";

// PainelAjustes (owner only): the shop, the connections and the message limits.

export type ShopSettings = {
  shopName: string;
  address: string;
  opensAt: string;
  closesAt: string;
  /** null: "don't guess" on Overview. */
  rewardCostCents: number | null;
  weekly: number;
  quietFrom: string;
  quietUntil: string;
};

export type LocationSummary = { id: string; name: string; people: number; stockItems: number };

export type Connection = { key: "apple" | "google" | "push" | "toast"; name: string; detail: string; working: boolean };

export async function shopSettings(db: Db = pool()): Promise<ShopSettings> {
  const row = await queryOne<ShopSettings>(
    `SELECT s.shop_name AS "shopName", COALESCE(l.address, '') AS address,
            to_char(COALESCE(l.opens_at, '07:30'), 'HH24:MI') AS "opensAt",
            to_char(COALESCE(l.closes_at, '17:00'), 'HH24:MI') AS "closesAt",
            s.reward_unit_cost_cents AS "rewardCostCents", s.weekly_message_limit AS weekly,
            to_char(s.quiet_from, 'HH24:MI') AS "quietFrom", to_char(s.quiet_until, 'HH24:MI') AS "quietUntil"
       FROM app_settings s
       LEFT JOIN LATERAL (SELECT * FROM locations WHERE active ORDER BY created_at LIMIT 1) l ON true`,
    [],
    db,
  );
  return row!;
}

/** "Locations": every shop, with its people on shift lists and stock list size. */
export async function locationSummaries(db: Db = pool()): Promise<LocationSummary[]> {
  return query<LocationSummary>(
    `SELECT l.id, l.name,
            (SELECT count(*) FROM staff WHERE active)::int AS people,
            (SELECT count(*) FROM stock_items i WHERE i.location_id = l.id AND i.active)::int AS "stockItems"
       FROM locations l WHERE l.active ORDER BY l.created_at`,
    [],
    db,
  );
}

/** "Connections", from the environment: nothing here is a secret, only whether it is set. */
export async function connections(db: Db = pool()): Promise<Connection[]> {
  const wallet = walletAvailability();
  const phones = await queryOne<{ n: number }>(
    `SELECT count(DISTINCT device_token)::int AS n FROM customer_push_devices`,
    [],
    db,
  );
  const push = Boolean(apnsConfig() && env().IOS_BUNDLE_ID);
  const n = phones?.n ?? 0;
  return [
    {
      key: "apple",
      name: "Apple Wallet",
      detail: wallet.apple
        ? "Signed by the shop"
        : wallet.appleHosted
          ? "Through PassEntry"
          : "Add the pass certificates to turn it on",
      working: wallet.apple || wallet.appleHosted,
    },
    {
      key: "google",
      name: "Google Wallet",
      detail: wallet.google ? "Cards can be saved" : "Add the Google Wallet issuer to turn it on",
      working: wallet.google,
    },
    {
      key: "push",
      name: "iPhone notifications",
      detail: push
        ? `Reaches ${n} ${n === 1 ? "phone" : "phones"}`
        : "Add the APNs key to turn it on. Messages wait until then.",
      working: push,
    },
    {
      key: "toast",
      name: "Toast POS",
      detail: toastConfig()
        ? "Reading people and POS clock-ins (read only)"
        : "Add the Toast API credentials to compare hours with the POS",
      working: Boolean(toastConfig()),
    },
  ];
}

export type SettingsInput = ShopSettings;

const LABELS: Record<keyof ShopSettings, string> = {
  shopName: "name",
  address: "address",
  opensAt: "opening time",
  closesAt: "closing time",
  rewardCostCents: "reward cost",
  weekly: "weekly limit",
  quietFrom: "quiet hours",
  quietUntil: "quiet hours",
};

/** Saves everything at once and writes one line to the log with what changed. */
export async function updateSettings(input: SettingsInput, staffId: string): Promise<ShopSettings> {
  return withTransaction(async (tx) => {
    const before = await shopSettings(tx);
    await query(
      `UPDATE app_settings SET shop_name = $1, reward_unit_cost_cents = $2, weekly_message_limit = $3,
              quiet_from = $4, quiet_until = $5, updated_by = $6`,
      [input.shopName.trim(), input.rewardCostCents, input.weekly, input.quietFrom, input.quietUntil, staffId],
      tx,
    );
    await query(
      `UPDATE locations SET address = $1, opens_at = $2, closes_at = $3
        WHERE id = (SELECT id FROM locations WHERE active ORDER BY created_at LIMIT 1)`,
      [input.address.trim(), input.opensAt, input.closesAt],
      tx,
    );
    const changed = [
      ...new Set(
        (Object.keys(LABELS) as (keyof ShopSettings)[])
          .filter((key) => String(before[key] ?? "") !== String(input[key] ?? ""))
          .map((key) => LABELS[key]),
      ),
    ];
    if (changed.length) {
      await logStaffAction(
        { staffId, area: "settings", action: "Changed the settings", detail: changed.join(", ") },
        tx,
      );
    }
    return shopSettings(tx);
  });
}
