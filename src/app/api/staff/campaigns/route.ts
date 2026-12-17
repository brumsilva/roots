import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { campaignSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { scheduleJobs } from "@/server/message-effects";
import { automaticMessages, cafeInstant, createCampaign, listCampaigns, reachAll } from "@/server/operations/campaigns";
import { requireStaff } from "@/server/session";

/** PainelNotificacoes: reach per audience, sent and scheduled, and the automatic switches. */
export const GET = handle(async () => {
  await connection();
  await requireStaff(MANAGERS);
  scheduleJobs();
  const [reach, campaigns, automatic] = await Promise.all([reachAll(), listCampaigns(), automaticMessages()]);
  return json({ reach, campaigns, automatic });
});

/** PtSend: now, or later (8am to 9pm, café time). */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  const { later, ...input } = await parseBody(request, campaignSchema);
  const sendAt = later ? cafeInstant(later.day, later.time).toISOString() : null;
  const result = await createCampaign({ ...input, sendAt }, staff.id);
  scheduleJobs();
  return json(result, { status: 201 });
});
