"use client";

import Link from "next/link";
import { Mark } from "@/components/brand/mark";
import { SPLASH_PATH } from "@/components/brand/splash-path";
import { useCustomer } from "./customer-context";
import { WalletButtons } from "./wallet-buttons";

const ART = ["leaf", "seed-slice", "bean"] as const;
const SPOTS = [
  [11, 107, 173, 212, -120, -20, 20],
  [339, 139, -155, 180, 144, 24, 24],
  [49, 185, 135, 134, 240, 40, 28],
  [325, 241, -141, 78, -180, -30, 20],
  [7, 289, 177, 30, 72, 12, 24],
  [357, 327, -173, -8, 300, 50, 28],
  [117, 93, 67, 226, -264, -44, 20],
  [239, 85, -55, 234, 108, 18, 24],
  [35, 361, 149, -42, -360, -60, 28],
  [337, 401, -153, -82, 48, 8, 20],
] as const;

/** design-handoff/source/CardReady: right after sign-up, with the Wallet offer. */
export function CardReady() {
  const { profile } = useCustomer();
  return (
    <div className="tela toca" style={{ background: "var(--berry)", color: "var(--on-berry)" }}>
      <div className="palco" style={{ height: "430px" }}>
        {SPOTS.map(([left, top, dx, dy, r, tilt, size], index) => (
          <span
            key={index}
            className="conf"
            aria-hidden="true"
            style={{
              left: `${left}px`,
              top: `${top}px`,
              transform: `rotate(${tilt}deg)`,
              ["--dx" as string]: `${dx}px`,
              ["--dy" as string]: `${dy}px`,
              ["--r" as string]: `${r}deg`,
              ["--d" as string]: `${index * 22}ms`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- fixed-colour sticker art */}
            <img src={`/brand/${ART[index % 3]}.svg`} width={size} height={size} alt="" style={{ display: "block" }} />
          </span>
        ))}
        <span style={{ position: "absolute", left: "40px", top: "290px" }}>
          <svg
            className="poca"
            width="310"
            height="99"
            viewBox="0 0 360 116"
            aria-hidden="true"
            style={{ color: "var(--peach)" }}
          >
            <path fill="currentColor" d={SPLASH_PATH} />
          </svg>
        </span>
        <span className="nasce" style={{ position: "absolute", left: "64px", top: "64px" }}>
          <span className="bicho danca">
            <Mark name="danca" width={263} height={268} color="var(--peach)" />
          </span>
        </span>
      </div>
      <div
        style={{
          position: "absolute",
          left: "20px",
          right: "20px",
          bottom: "28px",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        <h1 className="dl fala" style={{ fontSize: "72px" }}>
          You’re in
        </h1>
        <p className="p fala">
          Your card is ready. Keep it in your phone’s wallet and you won’t even need to open the app.
        </p>
        <div className="cheio" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <WalletButtons
            memberId={profile.member.id}
            layout="stack"
            size="md"
            labels={["Add to Apple Wallet", "Add to Google Wallet"]}
          />
        </div>
        <Link
          href="/app/card"
          className="brm-btn brm-btn-ghost brm-btn-md lk"
          style={{ width: "100%", color: "var(--on-berry)" }}
        >
          See my card
        </Link>
      </div>
    </div>
  );
}
