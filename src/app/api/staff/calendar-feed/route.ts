import type { NextRequest } from "next/server";
import { STAFF_ROLES } from "@/lib/types";
import { env } from "@/server/env";
import { handle, json } from "@/server/http";
import { resetCalendarFeed } from "@/server/operations/clock";
import { requireStaff } from "@/server/session";

/**
 * CLK-API-05: a new "Subscribe to my shifts" link; the previous one stops working. The token is
 * random and only its hash is stored, so the link carries no personal data (AG-04).
 */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(STAFF_ROLES);
  const token = await resetCalendarFeed(staff.id);
  const base = (env().PUBLIC_BASE_URL ?? request.nextUrl.origin).replace(/\/$/, "");
  const url = `${base}/api/calendar/${token}.ics`;
  const webcal = url.replace(/^https?:/, "webcal:");
  return json(
    {
      url,
      webcal,
      // Google reads subscriptions from a public https address (it rejects some webcal links).
      google: `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcal)}`,
    },
    { status: 201 },
  );
});
