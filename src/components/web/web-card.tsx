"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Mark, type MarkName } from "@/components/brand/mark";
import { StampSticker } from "@/components/brand/stamps";
import { Wave } from "@/components/brand/wave";
import { MemberQr } from "@/components/customer/member-qr";
import { WalletButtons } from "@/components/customer/wallet-buttons";
import { api } from "@/lib/api-client";
import { lookFor, rewardWord } from "@/lib/program-look";
import type { Member, ProgramBalance, Promotion } from "@/lib/types";
import Link from "next/link";
import { WebHeader } from "./web-header";
import { groupedCode } from "@/lib/format";

const LABEL: Record<string, string> = { coffee: "Coffee club", bowl: "Bowls", sandwich: "Sandwiches" };

function Stamps({ program, size }: { program: ProgramBalance; size: number }) {
  const shown = program.ready > 0 ? program.stampsRequired : program.progress;
  return (
    <div className="mini" role="img" aria-label={`${shown} of ${program.stampsRequired} stamps`}>
      {Array.from({ length: program.stampsRequired }, (_, index) =>
        index < shown ? (
          <StampSticker key={index} size={size} />
        ) : (
          <span key={index} className="vz" style={{ width: `${size - 2}px`, height: `${size - 2}px` }} />
        ),
      )}
    </div>
  );
}

const count = (program: ProgramBalance) =>
  program.ready > 0 ? `${program.ready} ready` : `${program.progress} of ${program.stampsRequired}`;

/**
 * design-handoff/source/WebCard: the card in a browser, for Android and anyone without the app.
 * It checks for new stamps every 15 seconds while open (UI-01).
 */
export function WebCard({ initial, promotions }: { initial: Member; promotions: Promotion[] }) {
  const router = useRouter();
  const [member, setMember] = useState(initial);

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      api<Member>(`/api/members/${encodeURIComponent(initial.member_code)}`)
        .then(setMember)
        .catch(() => undefined);
    }, 15_000);
    return () => clearInterval(timer);
  }, [initial.member_code]);

  const [main, ...others] = member.programs;
  const signOut = async () => {
    await api("/api/customer/auth/logout", { method: "POST" }).catch(() => undefined);
    router.replace("/");
    router.refresh();
  };
  if (!main) return null;
  const ready = main.ready > 0;
  const toGo = main.stampsRequired - main.progress;
  const look = lookFor(main);

  return (
    <div className="pag claro" style={{ display: "block" }}>
      <div style={{ position: "relative", background: "var(--blush)", overflow: "hidden", color: "var(--on-accent)" }}>
        <div style={{ maxWidth: "1180px", margin: "0 auto", padding: "0 24px 76px" }}>
          <WebHeader>
            <button
              type="button"
              onClick={() => void signOut()}
              className="brm-btn brm-btn-ghost brm-btn-md"
              style={{ color: "var(--on-accent)" }}
            >
              Sign out
            </button>
          </WebHeader>
          <div className="duo" style={{ gap: "64px", alignItems: "center", padding: "8px 0 16px" }}>
            <section
              aria-label="Your code"
              style={{
                flex: "0 1 400px",
                background: "var(--berry)",
                color: "var(--on-berry)",
                borderRadius: "28px",
                padding: "24px",
                display: "flex",
                flexDirection: "column",
                gap: "18px",
              }}
            >
              <div
                style={{
                  background: "#fff",
                  color: "var(--on-accent)",
                  borderRadius: "20px",
                  padding: "24px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: "12px",
                }}
              >
                <MemberQr code={member.member_code} size={220} label="Your Roots code. Show it at the counter." />
                <p className="sm">Pay first, then show this code.</p>
                <p className="code-txt" aria-label={`Your code, ${member.member_code}`}>
                  {groupedCode(member.member_code)}
                </p>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span className="st">{LABEL[main.id] ?? main.name}</span>
                <span className="sm num">{count(main)}</span>
              </div>
              <Stamps program={main} size={31} />
            </section>
            <div style={{ flex: "1 1 480px", display: "flex", flexDirection: "column", gap: "20px" }}>
              <div style={{ position: "relative", height: "290px" }} aria-hidden="true">
                {ready ? (
                  <Mark
                    name="dfree"
                    height={120}
                    color="var(--ink)"
                    style={{ position: "absolute", left: "0", top: "80px" }}
                  />
                ) : (
                  <Mark
                    name={`d${Math.min(10, toGo)}` as MarkName}
                    height={280}
                    color="var(--ink)"
                    style={{ position: "absolute", left: "0", top: "0" }}
                  />
                )}
                <div className="anda" style={{ position: "absolute", left: "130px", top: "0", lineHeight: "0" }}>
                  <span className="bicho corre">
                    <Mark name="corre" width={352} height={290} color="var(--terracotta)" />
                  </span>
                </div>
              </div>
              <h1 className="dl">
                {ready ? (
                  <>Your free {rewardWord(main.reward)} is ready</>
                ) : (
                  <>
                    <span className="sr-only">{toGo} </span>
                    {toGo === 1 ? look.word : `${look.word}s`} to your free one
                  </>
                )}
              </h1>
              <Link className="cta" href="/app/history" style={{ maxWidth: "320px" }}>
                See my last stamp
              </Link>
            </div>
          </div>
        </div>
        <Wave />
      </div>
      <main style={{ maxWidth: "1180px", margin: "0 auto", padding: "36px 24px 64px", color: "var(--ink)" }}>
        <div className="duo" style={{ gap: "32px", alignItems: "stretch" }}>
          {others.map((program) => (
            <div
              key={program.id}
              className="card"
              style={{ flex: "1 1 280px", padding: "22px", display: "flex", flexDirection: "column", gap: "12px" }}
            >
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <h2 className="st">{LABEL[program.id] ?? program.name}</h2>
                <span className="sm num">{count(program)}</span>
              </div>
              <Stamps program={program} size={32} />
              <p className="sm mu">{program.reward}</p>
            </div>
          ))}
          {promotions.slice(0, 1).map((promotion) => (
            <article
              key={promotion.id}
              style={{
                flex: "1 1 280px",
                background: "var(--peach)",
                color: "var(--on-accent)",
                borderRadius: "16px",
                padding: "22px",
              }}
            >
              <h2 className="serif">{promotion.title}</h2>
              <p className="p" style={{ marginTop: "6px" }}>
                {promotion.message}
              </p>
            </article>
          ))}
        </div>
        <div className="ch" style={{ marginTop: "28px" }}>
          <WalletButtons
            memberId={member.id}
            layout="row"
            size="md"
            labels={["Add to Apple Wallet", "Add to Google Wallet"]}
          />
          <p className="sm mu" style={{ marginLeft: "12px" }}>
            No app needed. This page always shows your latest stamps.
          </p>
        </div>
      </main>
    </div>
  );
}
