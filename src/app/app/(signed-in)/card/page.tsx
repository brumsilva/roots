import type { Metadata } from "next";
import { Suspense } from "react";
import { CardScreen } from "@/components/customer/card-screen";

export const metadata: Metadata = { title: "Your card" };

async function CardFor({ searchParams }: { searchParams: PageProps<"/app/card">["searchParams"] }) {
  const { card } = await searchParams;
  return <CardScreen initialProgram={typeof card === "string" ? card : undefined} />;
}

/** `?card=bowl` selects that card under the QR. The QR itself shows at once. */
export default function CardPage({ searchParams }: PageProps<"/app/card">) {
  return (
    <Suspense fallback={<CardScreen />}>
      <CardFor searchParams={searchParams} />
    </Suspense>
  );
}
