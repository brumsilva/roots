import { connection } from "next/server";
import { handle, json } from "@/server/http";
import { walletAvailability } from "@/server/wallet";

/** API-W1 */
export const GET = handle(async () => {
  await connection();
  return json(walletAvailability());
});
