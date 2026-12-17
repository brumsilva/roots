import { connection } from "next/server";
import { handle, json } from "@/server/http";
import { cachedMenu } from "@/server/menu-cache";

/** The menu (Cardapio, Produto). Public: no personal data, and the website shows it too. */
export const GET = handle(async () => {
  await connection();
  return json({ products: await cachedMenu() });
});
