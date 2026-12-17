"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { CLAIM_KEY } from "@/components/onboarding/join-flow";

/**
 * Someone opened a card link without being signed in. The code is kept on this device so the
 * stamps move to the account they create (claimMemberCode), then they sign up or sign in.
 */
export function RememberCard({ code }: { code: string }) {
  const router = useRouter();
  useEffect(() => {
    localStorage.setItem(CLAIM_KEY, code);
    router.replace(`/join?next=${encodeURIComponent(`/card/${code}`)}` as Route);
  }, [code, router]);
  return (
    <div className="pag" style={{ display: "grid", placeItems: "center" }}>
      <p className="p" role="status">
        Opening your card…
      </p>
    </div>
  );
}
