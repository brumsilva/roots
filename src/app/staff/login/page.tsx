import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffSignIn } from "@/components/staff/staff-sign-in";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Team sign in", robots: { index: false } };

async function SignIn({ searchParams }: { searchParams: PageProps<"/staff/login">["searchParams"] }) {
  const { next } = await searchParams;
  const target = next ? safeNext(next, "/staff") : null;
  return <StaffSignIn next={target?.startsWith("/staff") ? target : null} />;
}

/** Spec §5.2 /staff/login. */
export default function StaffLoginPage(props: PageProps<"/staff/login">) {
  return (
    <Suspense fallback={<StaffSignIn next={null} />}>
      <SignIn searchParams={props.searchParams} />
    </Suspense>
  );
}
