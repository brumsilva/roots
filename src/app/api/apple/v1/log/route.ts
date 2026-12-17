import type { NextRequest } from "next/server";

/** API-W7: Wallet reports problems here. Logs up to 20 entries. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { logs?: unknown } | null;
  const logs = Array.isArray(body?.logs) ? body.logs.slice(0, 20) : [];
  for (const entry of logs) console.warn("[apple-wallet]", String(entry).slice(0, 500));
  return new Response(null, { status: 200 });
}
