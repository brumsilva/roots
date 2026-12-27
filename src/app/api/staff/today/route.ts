import { connection } from "next/server";
import { STAFF_ROLES } from "@/lib/types";
import { handle, json } from "@/server/http";
import { activePromotions } from "@/server/loyalty";
import { onShiftToday, recordedToday } from "@/server/operations/shifts";
import { requireStaff } from "@/server/session";

/** BalcaoMais: who is on, what I recorded today and today's offers, and who is asking (optional, AG-06). */
export const GET = handle(async () => {
  await connection();
  const staff = await requireStaff(STAFF_ROLES);
  const [onShift, recorded, offers] = await Promise.all([onShiftToday(), recordedToday(staff.id), activePromotions()]);
  return json({ onShift, recorded, offers, me: { role: staff.role, name: staff.name } });
});
