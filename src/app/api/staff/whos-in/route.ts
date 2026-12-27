import { connection } from "next/server";
import { MANAGERS } from "@/lib/types";
import { handle, json } from "@/server/http";
import { whoIsIn } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";

/** CLK-RF-50: who is working, on a break or late now. Owners and managers. */
export const GET = handle(async () => {
  await connection();
  await requireStaff(MANAGERS);
  return json({ people: await whoIsIn() });
});
