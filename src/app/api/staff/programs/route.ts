import { connection } from "next/server";
import { MANAGERS } from "@/lib/types";
import { handle, json } from "@/server/http";
import { programRules } from "@/server/loyalty";
import { requireStaff } from "@/server/session";

/** PainelFidelidade: managers can read the rules; only owners publish. */
export const GET = handle(async () => {
  await connection();
  await requireStaff(MANAGERS);
  return json({ programs: await programRules() });
});
