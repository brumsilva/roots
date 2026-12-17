import type { NextRequest } from "next/server";
import { shiftSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { cafeInstant } from "@/server/operations/campaigns";
import { addShift } from "@/server/operations/shifts";
import { requireStaff } from "@/server/session";

/** "Add a shift" on PainelEquipe. Owners and managers (AG-03). */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  const { staffId, day, starts, ends } = await parseBody(request, shiftSchema);
  const shift = await addShift({
    staffId,
    startsAt: cafeInstant(day, starts).toISOString(),
    endsAt: cafeInstant(day, ends).toISOString(),
    createdBy: staff.id,
  });
  return json(shift, { status: 201 });
});
