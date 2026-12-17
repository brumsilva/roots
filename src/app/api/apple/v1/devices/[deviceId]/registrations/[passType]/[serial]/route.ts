import type { NextRequest } from "next/server";
import { z } from "zod";
import { authorisePass, registerDevice, unregisterDevice } from "@/server/wallet/apple-web-service";

type Context = RouteContext<"/api/apple/v1/devices/[deviceId]/registrations/[passType]/[serial]">;

const body = z.object({ pushToken: z.string().min(1).max(200) });

/** API-W4: a device starts following a pass. */
export async function POST(request: NextRequest, context: Context) {
  const { deviceId, passType, serial } = await context.params;
  if (!(await authorisePass(passType, serial, request.headers.get("authorization")))) {
    return new Response(null, { status: 401 });
  }
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || deviceId.length > 200) return new Response(null, { status: 400 });
  const created = await registerDevice(deviceId, passType, serial, parsed.data.pushToken);
  return new Response(null, { status: created ? 201 : 200 });
}

/** API-W4: a device stops following a pass. */
export async function DELETE(request: NextRequest, context: Context) {
  const { deviceId, passType, serial } = await context.params;
  if (!(await authorisePass(passType, serial, request.headers.get("authorization")))) {
    return new Response(null, { status: 401 });
  }
  await unregisterDevice(deviceId, serial);
  return new Response(null, { status: 200 });
}
