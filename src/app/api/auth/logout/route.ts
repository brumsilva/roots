import { handle, json } from "@/server/http";
import { endSession } from "@/server/session";

/** API-S2 */
export const POST = handle(async () => {
  await endSession("staff");
  return json({ ok: true });
});
