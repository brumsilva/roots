"use client";

import { Mark } from "@/components/brand/mark";
import { SPLASH_PATH } from "@/components/brand/splash-path";
import type { ProgramBalance } from "@/lib/types";
import { freeName } from "./counter-confirm";

const ART = ["leaf", "seed-slice", "bean"] as const;
const SPOTS = [
  [11, 107, 173, 202, -120, -20, 20],
  [339, 139, -155, 170, 144, 24, 24],
  [49, 185, 135, 124, 240, 40, 28],
  [325, 241, -141, 68, -180, -30, 20],
  [7, 289, 177, 20, 72, 12, 24],
  [357, 327, -173, -18, 300, 50, 28],
  [117, 93, 67, 216, -264, -44, 20],
  [239, 85, -55, 224, 108, 18, 24],
  [35, 361, 149, -52, -360, -60, 28],
  [337, 401, -153, -92, 48, 8, 20],
] as const;

/** The "done" half of design-handoff/source/BalcaoConfirmar, and BtRedeemed. */
export function CounterDone({
  title,
  line,
  ready,
  busy,
  onRedeem,
  onNext,
}: {
  title: string;
  line: string;
  ready: ProgramBalance[];
  busy: boolean;
  onRedeem: (program: ProgramBalance) => void;
  onNext: () => void;
}) {
  return (
    <div
      className="toca rapido"
      style={{
        height: "100%",
        background: "var(--blush)",
        color: "var(--on-accent)",
        position: "relative",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        padding: "0 20px 28px",
        gap: "14px",
      }}
    >
      <div className="palco" style={{ top: "44px" }}>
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
        <span style={{ position: "absolute", left: "35px", top: "288px" }}>
          <svg
            className="poca"
            width="320"
            height="103"
            viewBox="0 0 360 116"
            aria-hidden="true"
            style={{ color: "var(--berry-print)" }}
          >
            <path fill="currentColor" d={SPLASH_PATH} />
          </svg>
        </span>
        <span className="nasce" style={{ position: "absolute", left: "72px", top: "76px" }}>
          <span className="bicho danca">
            <Mark name="danca" width={248} height={252} color="var(--terracotta)" />
          </span>
        </span>
      </div>
      <h1 className="dl" style={{ fontSize: "60px", position: "relative" }} aria-live="polite">
        {title}
      </h1>
      <p className="p" style={{ position: "relative" }}>
        {line}
      </p>
      {ready.map((program) => (
        <div key={program.id} className="cheio" style={{ position: "relative" }}>
          <button
            className="brm-btn brm-btn-primary brm-btn-md"
            type="button"
            onClick={() => onRedeem(program)}
            disabled={busy}
          >
            {program.id === "coffee"
              ? "Redeem free coffee"
              : `Redeem ${freeName(program.reward).replace(/^Free /, "")}, ${program.itemName} card`}
          </button>
        </div>
      ))}
      <button
        className="brm-btn brm-btn-secondary brm-btn-md"
        type="button"
        style={{ minHeight: "56px", position: "relative" }}
        onClick={onNext}
      >
        Next customer
      </button>
      <p className="sm" style={{ textAlign: "center", position: "relative" }}>
        Made a mistake? A manager can fix the balance, with a reason.
      </p>
    </div>
  );
}
