"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Mark, Wordmark } from "@/components/brand/mark";
import { STAMP_TILT, StampSticker } from "@/components/brand/stamps";
import { Chip } from "@/components/ui/bramble";
import { useCustomer } from "./customer-context";
import { MemberQr } from "./member-qr";
import { NavCliente } from "./nav-cliente";
import { WalletButtons } from "./wallet-buttons";
import { groupedCode } from "@/lib/format";

const CHIP_LABEL: Record<string, string> = { coffee: "Coffee", bowl: "Bowls", sandwich: "Sandwiches" };

/** design-handoff/source/Cartao (and StNoWallet): the QR the team scans, plus the three cards. */
export function CardScreen({ initialProgram }: { initialProgram?: string }) {
  const { profile, watchClosely } = useCustomer();
  const programs = profile.member.programs;
  const [selected, setSelected] = useState(
    programs.some((program) => program.id === initialProgram) ? initialProgram! : (programs[0]?.id ?? "coffee"),
  );
  const program = programs.find((item) => item.id === selected) ?? programs[0];

  // With the QR on screen, check every 3 s for 3 minutes so the stamp shows up at once.
  useEffect(() => {
    watchClosely(true);
    return () => watchClosely(false);
  }, [watchClosely]);

  const name = `${profile.first_name} ${profile.last_name}`.trim();
  const shown = program ? (program.ready > 0 ? program.stampsRequired : program.progress) : 0;

  return (
    <div className="tela cli" style={{ background: "var(--berry)", color: "var(--on-berry)" }}>
      <div className="rola" style={{ gap: "18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Wordmark style={{ paddingTop: "2px" }} />
          <Link href="/app/history" className="brm-btn brm-btn-secondary brm-btn-sm lk" style={{ minHeight: "44px" }}>
            History
          </Link>
        </div>
        <section
          className="fixo"
          aria-label="Your code"
          style={{
            position: "relative",
            marginTop: "22px",
            background: "#ffffff",
            color: "var(--on-accent)",
            borderRadius: "28px",
            padding: "24px 20px 14px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "10px",
          }}
        >
          <div className="anda" style={{ position: "absolute", left: "128px", top: "-87px", lineHeight: "0" }}>
            <span className="bicho flutua">
              <Mark name="zen" width={116} height={94} color="var(--peach)" />
            </span>
          </div>
          <MemberQr code={profile.member.member_code} label="Your Roots code. Show it at the counter." />
          <div style={{ textAlign: "center" }}>
            <h1 className="tt">{name}</h1>
            <p className="sm">Pay first, then show this code.</p>
            <p className="code-txt" aria-label={`Your code, ${profile.member.member_code}`}>
              {groupedCode(profile.member.member_code)}
            </p>
          </div>
        </section>
        <div role="group" aria-label="Loyalty card" className="chips" style={{ display: "flex", gap: "8px" }}>
          {programs.map((item) => (
            <Chip key={item.id} tone="peach" selected={item.id === selected} onToggle={() => setSelected(item.id)}>
              {CHIP_LABEL[item.id] ?? item.name}
            </Chip>
          ))}
        </div>
        {program ? (
          <section style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
              <h2 className="st">{program.reward}</h2>
              <span className="sm num" style={{ flex: "none" }}>
                {program.ready > 0 ? `${program.ready} ready` : `${program.progress} of ${program.stampsRequired}`}
              </span>
            </div>
            <div
              role="img"
              aria-label={`${shown} of ${program.stampsRequired} stamps`}
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
                gap: "10px",
                justifyItems: "center",
              }}
            >
              {Array.from({ length: program.stampsRequired }, (_, index) =>
                index < shown ? (
                  <span
                    key={`${selected}-${index}`}
                    className="cola"
                    style={{ display: "grid", animationDelay: `${index * 30}ms` }}
                  >
                    <StampSticker size={42} tilt={STAMP_TILT[index % 5]} />
                  </span>
                ) : (
                  <span
                    key={`${selected}-${index}`}
                    className="num"
                    style={{
                      width: "42px",
                      height: "42px",
                      boxSizing: "border-box",
                      border: "2px dashed #d3bfd8",
                      color: "#d3bfd8",
                      borderRadius: "999px",
                      display: "grid",
                      placeItems: "center",
                      fontSize: "14px",
                      fontWeight: "700",
                    }}
                  >
                    {index + 1}
                  </span>
                ),
              )}
            </div>
          </section>
        ) : null}
        <WalletButtons memberId={profile.member.id} layout="row" />
      </div>
      <NavCliente active="card" />
    </div>
  );
}
