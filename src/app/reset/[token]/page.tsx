import type { Metadata } from "next";
import { Suspense } from "react";
import { ExpiredLink, NewPasswordForm } from "@/components/onboarding/new-password-form";
import { resetTokenSchema } from "@/lib/schemas";
import { peekPasswordReset } from "@/server/password-reset";

export const metadata: Metadata = { title: "New password", robots: { index: false }, referrer: "no-referrer" };

async function Reset({ params }: { params: PageProps<"/reset/[token]">["params"] }) {
  const { token } = await params;
  const parsed = resetTokenSchema.safeParse(token);
  const found = parsed.success ? await peekPasswordReset(parsed.data) : null;
  if (!found || !parsed.success) return <ExpiredLink />;
  return <NewPasswordForm token={parsed.data} email={found.email} />;
}

/** The link in the reset email (EmailReset). The token is single-use and not personal data. */
export default function ResetPage(props: PageProps<"/reset/[token]">) {
  return (
    <Suspense fallback={<div className="tela cli" />}>
      <Reset params={props.params} />
    </Suspense>
  );
}
