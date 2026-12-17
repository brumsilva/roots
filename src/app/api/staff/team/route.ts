import { connection } from "next/server";
import { MANAGERS } from "@/lib/types";
import { handle, json } from "@/server/http";
import { onShiftToday } from "@/server/operations/shifts";
import { pendingInvites, teamMembers } from "@/server/operations/team";
import { requireStaff } from "@/server/session";

/** PainelEquipe: people, open invites and today's shifts. Owners and managers. */
export const GET = handle(async () => {
  await connection();
  await requireStaff(MANAGERS);
  const [members, invites, shifts] = await Promise.all([teamMembers(), pendingInvites(), onShiftToday()]);
  return json({ members, invites, shifts });
});
