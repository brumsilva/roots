import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { env } from "@/server/env";
import { HttpError, handle, json } from "@/server/http";
import { runJobs } from "@/server/message-effects";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** For a cron: sends scheduled messages and drains the push, Wallet and email queues. */
export const POST = handle(async (request: NextRequest) => {
  const secret = env().JOBS_SECRET;
  const given = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || !same(given, secret)) throw new HttpError(401, "Not allowed.");
  await runJobs();
  return json({ ok: true });
});
