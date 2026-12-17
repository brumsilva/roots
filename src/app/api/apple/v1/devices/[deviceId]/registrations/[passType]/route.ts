import type { NextRequest } from "next/server";
import { json } from "@/server/http";
import { updatedSerials } from "@/server/wallet/apple-web-service";

/** API-W5: which of this device's passes changed since the last tag. */
export async function GET(
  request: NextRequest,
  context: RouteContext<"/api/apple/v1/devices/[deviceId]/registrations/[passType]">,
) {
  const { deviceId, passType } = await context.params;
  const result = await updatedSerials(deviceId, passType, request.nextUrl.searchParams.get("passesUpdatedSince"));
  if (!result) return new Response(null, { status: 204 });
  return json(result);
}
