import type { NextRequest } from "next/server";
import { toastLinkSchema } from "@/lib/schemas";
import { handle, json, parseBody } from "@/server/http";
import { linkToast } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";

/** Link or unlink one person to their Toast employee. Owners only. */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(["owner"]);
  const { staffId, employeeGuid } = await parseBody(request, toastLinkSchema);
  await linkToast({ staffId, employeeGuid, by: staff.id });
  return json({ ok: true });
});
