import { connection } from "next/server";
import { handle, json } from "@/server/http";
import { customerMessages } from "@/server/operations/campaigns";
import { requireCustomer } from "@/server/session";

/** Avisos: messages the café sent to this customer. New and optional (AG-06). */
export const GET = handle(async () => {
  await connection();
  const { accountId } = await requireCustomer();
  return json({ messages: await customerMessages(accountId) });
});
