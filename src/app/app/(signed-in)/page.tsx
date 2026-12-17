import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeScreen } from "@/components/customer/home-screen";

export const metadata: Metadata = { title: "Home" };

async function HomeFor({ searchParams }: { searchParams: PageProps<"/app">["searchParams"] }) {
  const { card } = await searchParams;
  return <HomeScreen initialProgram={typeof card === "string" ? card : undefined} />;
}

/** `?card=bowl` opens the home on that card (links from Rewards). The shell shows the first card at once. */
export default function HomePage({ searchParams }: PageProps<"/app">) {
  return (
    <Suspense fallback={<HomeScreen />}>
      <HomeFor searchParams={searchParams} />
    </Suspense>
  );
}
