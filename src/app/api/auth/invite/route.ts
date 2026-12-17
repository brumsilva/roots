import type { NextRequest } from "next/server";
import { acceptInviteSchema } from "@/lib/schemas";
import { handle, json, parseBody } from "@/server/http";
import { acceptInvite } from "@/server/operations/team";
import { clientIp, enforce, registerLimits } from "@/server/rate-limit";
import { startSession } from "@/server/session";

/** InviteAccept: name and password, then signed in. 410 when the invite is used or expired. */
export const POST = handle(async (request: NextRequest) => {
  await enforce(registerLimits(clientIp(request.headers)));
  const { token, name, password } = await parseBody(request, acceptInviteSchema);
  const staff = await acceptInvite({ token, name, password });
  await startSession("staff", staff);
  return json({ ok: true, role: staff.role }, { status: 201 });
});
