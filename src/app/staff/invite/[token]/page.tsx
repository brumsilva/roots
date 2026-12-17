import type { Metadata } from "next";
import { Suspense } from "react";
import { InviteAccept, InviteExpired } from "@/components/staff/invite-accept";
import { resetTokenSchema } from "@/lib/schemas";
import { peekInvite } from "@/server/operations/team";

export const metadata: Metadata = { title: "Join the team", robots: { index: false }, referrer: "no-referrer" };

async function Invite({ params }: { params: PageProps<"/staff/invite/[token]">["params"] }) {
  const { token } = await params;
  const parsed = resetTokenSchema.safeParse(token);
  const invite = parsed.success ? await peekInvite(parsed.data) : null;
  if (!invite || !parsed.success) return <InviteExpired />;
  return <InviteAccept token={parsed.data} {...invite} />;
}

/** The link in the invite email. The token is single-use and not personal data. */
export default function InvitePage(props: PageProps<"/staff/invite/[token]">) {
  return (
    <Suspense fallback={<div className="tela cli" />}>
      <Invite params={props.params} />
    </Suspense>
  );
}
