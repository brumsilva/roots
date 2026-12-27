import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { shopLocationSchema } from "@/lib/schemas";
import { handle, json, parseBody } from "@/server/http";
import { setShopLocation, shopLocation } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";

/** CLK-API-11: where the shop is for "at the shop", and how wide. Owners only. */
export const GET = handle(async () => {
  await connection();
  await requireStaff(["owner"]);
  return json(await shopLocation());
});

export const PATCH = handle(async (request: NextRequest) => {
  const staff = await requireStaff(["owner"]);
  const body = await parseBody(request, shopLocationSchema);
  await setShopLocation({ ...body, staffId: staff.id });
  return json(await shopLocation());
});
