import "server-only";
import type { ProgramChange } from "@/lib/types";
import { apnsConfig, sendApns } from "./apns";
import { query } from "./db";
import { env } from "./env";
import { automaticEnabled } from "./operations/campaigns";
import { stampPushCopy } from "./push-copy";

/**
 * Stamp push for the iOS app (spec §4.4). Sent only when APNs is configured and the card
 * has device tokens. Tokens APNs reports as gone (410) are deleted.
 */
export async function sendStampPush(memberId: string, changes: ProgramChange[]): Promise<void> {
  const bundleId = env().IOS_BUNDLE_ID;
  if (!apnsConfig() || !bundleId || changes.length === 0) return;

  const devices = await query<{ device_token: string }>(
    `SELECT d.device_token FROM customer_push_devices d
       JOIN members m ON m.id = d.member_id
      WHERE d.member_id = $1 AND m.card_push_opt_in`,
    [memberId],
  );
  if (devices.length === 0) return;

  // "One stamp to go" and "Reward ready" ride on this push; their switches live on PainelNotificacoes.
  const top = changes[0]!;
  const milestone = top.ready > 0 ? "reward_ready" : top.progress === top.stampsRequired - 1 ? "one_to_go" : null;
  if (milestone && !(await automaticEnabled(milestone))) return;

  const [lastEvent] = await query<{ id: string }>(
    `SELECT id FROM loyalty_events WHERE member_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
    [memberId],
  );
  const { title, body } = stampPushCopy(changes);
  const main = changes[0]!;
  const payload = {
    // mutable-content lets the app's notification extension add the Roots picture (logo and mascot).
    aps: { alert: { title, body }, sound: "default", category: "ROOTS_STAMP_ADDED", "mutable-content": 1 },
    screen: "loyalty",
    celebrate: true,
    // Added by the design handoff so the app can open the right celebration (03-animacoes.md).
    program: main.id,
    added: main.added,
    balance: main.balance,
    goal: main.stampsRequired,
    rewardReady: main.ready > 0,
    eventId: lastEvent?.id,
  };

  const results = await sendApns(
    devices.map((device) => ({
      deviceToken: device.device_token,
      topic: bundleId,
      pushType: "alert" as const,
      payload,
    })),
  );
  const gone = results.filter((result) => result.status === 410).map((result) => result.deviceToken);
  if (gone.length > 0) {
    await query(`DELETE FROM customer_push_devices WHERE member_id = $1 AND device_token = ANY($2::text[])`, [
      memberId,
      gone,
    ]);
  }
}
