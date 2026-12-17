import type { Metadata } from "next";
import { Suspense } from "react";
import { WebJoin } from "@/components/web/web-join";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Join the club" };

async function Join({ searchParams }: { searchParams: PageProps<"/join">["searchParams"] }) {
  const { mode, next } = await searchParams;
  return <WebJoin initialMode={mode === "signin" ? "signin" : "join"} next={next ? safeNext(next) : null} />;
}

export default function JoinPage(props: PageProps<"/join">) {
  return (
    <Suspense fallback={<WebJoin initialMode="join" next={null} />}>
      <Join searchParams={props.searchParams} />
    </Suspense>
  );
}
