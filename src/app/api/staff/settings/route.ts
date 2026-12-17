import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { settingsSchema } from "@/lib/schemas";
import { handle, json, parseBody } from "@/server/http";
import { connections, locationSummaries, shopSettings, updateSettings } from "@/server/operations/settings";
import { requireStaff } from "@/server/session";

/** PainelAjustes. Owner only (AG-03). */
export const GET = handle(async () => {
  await connection();
  await requireStaff(["owner"]);
  const [settings, locations, links] = await Promise.all([shopSettings(), locationSummaries(), connections()]);
  return json({ settings, locations, connections: links });
});

export const PATCH = handle(async (request: NextRequest) => {
  const staff = await requireStaff(["owner"]);
  const input = await parseBody(request, settingsSchema);
  return json({ settings: await updateSettings(input, staff.id) });
});
