import type { NextRequest } from "next/server";
import { automaticSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { setAutomatic } from "@/server/operations/campaigns";
import { requireStaff } from "@/server/session";

/** The "Automatic" switches. */
export const PATCH = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  const { key, enabled } = await parseBody(request, automaticSchema);
  await setAutomatic(key, enabled, staff.id);
  return json({ ok: true });
});
