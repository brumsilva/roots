import type { NextRequest } from "next/server";
import { staffInviteSchema } from "@/lib/schemas";
import { MANAGERS } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { inviteStaff } from "@/server/operations/team";
import { clientIp, enforce, tokenLimits } from "@/server/rate-limit";
import { requireStaff } from "@/server/session";

/** PtInvite: the link goes out by email, through the queue. */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  await enforce(tokenLimits("invite", staff.id, clientIp(request.headers)));
  const { email, role } = await parseBody(request, staffInviteSchema);
  const invite = await inviteStaff({ email, role, invitedBy: staff.id, origin: request.nextUrl.origin });
  return json(invite, { status: 201 });
});
