import type { NextRequest } from "next/server";
import { campaignPatchSchema, uuidSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { DomainError } from "@/server/api-errors";
import { handle, json, parseBody } from "@/server/http";
import { cancelCampaign } from "@/server/operations/campaigns";
import { requireStaff } from "@/server/session";

/** Cancels a scheduled message before it goes out. */
export const PATCH = handle(async (request: NextRequest, context: RouteContext<"/api/staff/campaigns/[id]">) => {
  const staff = await requireStaff(MANAGERS);
  const parsed = uuidSchema.safeParse((await context.params).id);
  if (!parsed.success) throw new DomainError("CAMPAIGN_NOT_FOUND");
  await parseBody(request, campaignPatchSchema);
  await cancelCampaign(parsed.data, staff.id);
  return json({ ok: true });
});
