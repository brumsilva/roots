import { connection } from "next/server";
import { MANAGERS } from "@/lib/types";
import { handle, json } from "@/server/http";
import { overview } from "@/server/operations/overview";
import { requireStaff } from "@/server/session";

/** PainelGeral for the iOS panel: the same numbers as /staff, plus who is asking. Owners and managers. */
export const GET = handle(async () => {
  await connection();
  const staff = await requireStaff(MANAGERS);
  const data = await overview();
  return json({ ...data, staff: { name: staff.name, role: staff.role } });
});
