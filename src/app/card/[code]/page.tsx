import type { Metadata, Route } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { RememberCard } from "@/components/web/remember-card";
import { WebCard } from "@/components/web/web-card";
import { activePromotions, buildMember, findOpenMemberByCode } from "@/server/loyalty";
import { currentCustomer } from "@/server/session";

// The code is a bearer secret: keep it out of search engines and referrers.
export const metadata: Metadata = {
  title: "Your card",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

function NotYours() {
  return (
    <div className="pag" style={{ display: "grid", placeItems: "center", padding: "48px 24px" }}>
      <div style={{ maxWidth: "420px", display: "flex", flexDirection: "column", gap: "16px" }}>
        <h1 className="dm">This card belongs to another account.</h1>
        <p className="p mu">Sign in with the account that owns it, or open your own card.</p>
        <Link className="brm-btn brm-btn-primary brm-btn-md lk" href={"/app/card" as Route}>
          Open my card
        </Link>
      </div>
    </div>
  );
}

async function Card({ params }: { params: PageProps<"/card/[code]">["params"] }) {
  const { code } = await params;
  const customer = await currentCustomer();
  if (!customer) return <RememberCard code={code} />;
  const row = code.length <= 100 ? await findOpenMemberByCode(code) : undefined;
  // Same answer for "no such card" and "someone else's" (API-C12), so codes can't be probed.
  if (!row || row.account_id !== customer.accountId) return <NotYours />;
  const [member, promotions] = await Promise.all([buildMember(row), activePromotions()]);
  return <WebCard initial={member} promotions={promotions} />;
}

/** design-handoff/source/WebCard. The page is public; its data needs the owner (API-C12, SEC-05). */
export default function CardPage({ params }: PageProps<"/card/[code]">) {
  return (
    <Suspense fallback={<div className="pag" aria-busy="true" style={{ background: "var(--blush)" }} />}>
      <Card params={params} />
    </Suspense>
  );
}
