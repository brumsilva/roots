import "server-only";
import { timingSafeEqual } from "node:crypto";
import { sendApns } from "../apns";
import { query, queryOne } from "../db";
import { env } from "../env";
import { type WalletMember, type WalletProvider, appleUpdatesAvailable } from "./index";

// Apple's PassKit web service (API-W4..W7). Authentication: `Authorization: ApplePass {member_code}`.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sameSecret(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** SEC-06: the pass token is the member code, compared in constant time. */
export async function authorisePass(passType: string, serial: string, authorization: string | null) {
  if (passType !== env().APPLE_PASS_TYPE_ID || !UUID.test(serial)) return null;
  const token = authorization?.startsWith("ApplePass ") ? authorization.slice("ApplePass ".length) : null;
  if (!token) return null;
  const member = await queryOne<{ id: string; member_code: string }>(
    `SELECT id, member_code FROM members WHERE id = $1 AND closed_at IS NULL`,
    [serial],
  );
  if (!member || !sameSecret(member.member_code, token)) return null;
  return member;
}

/** Returns true when the device was new (201), false when it was already registered (200). */
export async function registerDevice(device: string, passType: string, serial: string, pushToken: string) {
  const rows = await query<{ inserted: boolean }>(
    `INSERT INTO apple_wallet_devices (device_library_identifier, push_token, pass_serial, pass_type_identifier)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (device_library_identifier, pass_serial) DO UPDATE SET push_token = EXCLUDED.push_token
     RETURNING (xmax = 0) AS inserted`,
    [device, pushToken, serial, passType],
  );
  return rows[0]?.inserted ?? false;
}

export async function unregisterDevice(device: string, serial: string) {
  await query(
    `DELETE FROM apple_wallet_devices WHERE device_library_identifier = $1 AND pass_serial = $2`,
    [device, serial],
  );
}

/** API-W5. The tag is the Unix time of the newest change, in seconds. */
export async function updatedSerials(device: string, passType: string, since: string | null) {
  const sinceSeconds = since && /^\d+$/.test(since) ? Number(since) : 0;
  const rows = await query<{ serial: string; updated: number }>(
    `SELECT d.pass_serial::text AS serial,
            EXTRACT(EPOCH FROM GREATEST(m.updated_at, COALESCE(MAX(e.created_at), m.updated_at)))::bigint::int AS updated
       FROM apple_wallet_devices d
       JOIN members m ON m.id = d.pass_serial AND m.closed_at IS NULL
       LEFT JOIN loyalty_events e ON e.member_id = m.id
      WHERE d.device_library_identifier = $1 AND d.pass_type_identifier = $2
      GROUP BY d.pass_serial, m.updated_at`,
    [device, passType],
  );
  const changed = rows.filter((row) => row.updated > sinceSeconds);
  if (changed.length === 0) return null;
  return {
    serialNumbers: changed.map((row) => row.serial),
    lastUpdated: String(Math.max(...changed.map((row) => row.updated))),
  };
}

/** Tells every device holding the pass to fetch it again (a background push, production host). */
export const appleProvider: WalletProvider = {
  name: "apple",
  available: appleUpdatesAvailable,
  async sync(member: WalletMember) {
    const passType = env().APPLE_PASS_TYPE_ID!;
    const devices = await query<{ push_token: string }>(
      `SELECT DISTINCT push_token FROM apple_wallet_devices WHERE pass_serial = $1`,
      [member.id],
    );
    if (devices.length === 0) return;
    const results = await sendApns(
      devices.map((device) => ({
        deviceToken: device.push_token,
        topic: passType,
        pushType: "background" as const,
        payload: {},
      })),
      "production",
    );
    const gone = results.filter((result) => result.status === 410).map((result) => result.deviceToken);
    if (gone.length > 0) {
      await query(`DELETE FROM apple_wallet_devices WHERE push_token = ANY($1::text[])`, [gone]);
    }
    const failed = results.find((result) => result.status >= 500 || result.status === 0);
    if (failed) throw new Error(`APNs ${failed.status} ${failed.reason ?? ""}`.trim());
  },
};
