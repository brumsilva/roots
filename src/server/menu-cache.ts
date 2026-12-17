import "server-only";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import type { Product } from "@/lib/types";
import { menu } from "./products";

export const MENU_TAG = "menu";

/** The menu changes a few times a day at most, so pages read it from the cache (Cache Components). */
export async function cachedMenu(): Promise<Product[]> {
  "use cache";
  cacheTag(MENU_TAG);
  cacheLife("hours");
  return menu();
}

/** After an edit in the panel or "sold out" at the counter: customers see it on the next request. */
export function expireMenu() {
  revalidateTag(MENU_TAG, { expire: 0 });
}
