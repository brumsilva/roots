import type { NextRequest } from "next/server";
import { resetPasswordSchema } from "@/lib/schemas";
import { handle, json, parseBody } from "@/server/http";
import { resetPassword } from "@/server/password-reset";
import { clientIp, enforce, registerLimits } from "@/server/rate-limit";

/** Uses a reset link: 410 when it is used or expired. */
export const POST = handle(async (request: NextRequest) => {
  await enforce(registerLimits(clientIp(request.headers)));
  const { token, password } = await parseBody(request, resetPasswordSchema);
  await resetPassword(token, password);
  return json({ ok: true });
});
