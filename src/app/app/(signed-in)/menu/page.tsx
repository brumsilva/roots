import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { MenuScreen } from "@/components/customer/menu-screen";
import { cachedMenu } from "@/server/menu-cache";

export const metadata: Metadata = { title: "Menu" };

async function Menu() {
  // Read at request time (from the cache), so the build never needs the database.
  await connection();
  return <MenuScreen products={await cachedMenu()} />;
}

export default function MenuPage() {
  return (
    <Suspense fallback={<MenuScreen products={[]} loading />}>
      <Menu />
    </Suspense>
  );
}
