import { after, type NextRequest } from "next/server";
import { forgotPasswordSchema } from "@/lib/schemas";
import { processEmailQueue } from "@/server/email-queue";
import { handle, json, parseBody } from "@/server/http";
import { requestPasswordReset } from "@/server/password-reset";
import { clientIp, enforce, tokenLimits } from "@/server/rate-limit";

/** Sends a reset link if the email has an account. Same answer either way. */
export const POST = handle(async (request: NextRequest) => {
  const { email } = await parseBody(request, forgotPasswordSchema);
  await enforce(tokenLimits("reset", email, clientIp(request.headers)));
  await requestPasswordReset(email, request.nextUrl.origin);
  after(() => processEmailQueue().catch((error) => console.error("email queue", error)));
  return json({ ok: true }, { status: 202 });
});
