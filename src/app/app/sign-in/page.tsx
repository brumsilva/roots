import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInForm } from "@/components/onboarding/sign-in-form";
import { safeNext } from "@/lib/safe-next";
import { socialSignIn } from "@/server/social-sign-in";

export const metadata: Metadata = { title: "Sign in" };

async function Form({ searchParams }: { searchParams: PageProps<"/app/sign-in">["searchParams"] }) {
  const { next } = await searchParams;
  return <SignInForm next={safeNext(next)} social={socialSignIn()} />;
}

export default function SignInPage(props: PageProps<"/app/sign-in">) {
  return (
    <Suspense fallback={<SignInForm next="/app" social={socialSignIn()} />}>
      <Form searchParams={props.searchParams} />
    </Suspense>
  );
}
