"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { Icon } from "@/components/brand/icons";
import { Mark, type MarkName, Wordmark } from "@/components/brand/mark";
import { SPLASH_PATH } from "@/components/brand/splash-path";
import { STAMP_TILT, StampSticker } from "@/components/brand/stamps";
import { lookFor, rewardWord } from "@/lib/program-look";
import { type Celebration, useCustomer } from "./customer-context";

// design-handoff/source/StampIn and 03-animacoes.md. The timings live in roots.css
// (.toca .cai/.poca/.conf/.nasce/.bate/.fala/.volta/.carimbo); this component sets the stage.

type Confetti = "leaf" | "bean" | "blueberry" | "seed-slice";

/** Where each confetto lands and where it flies from (the poça), in the 390 pt stage. */
const CONFETTI_SPOTS = [
  { left: 13, top: 279, dx: 211, dy: 80, r: 120, tilt: 20, size: 20 },
  { left: 117, top: 85, dx: 107, dy: 274, r: -264, tilt: -44, size: 24 },
  { left: 251, top: 81, dx: -27, dy: 278, r: 108, tilt: 18, size: 28 },
  { left: 361, top: 117, dx: -137, dy: 242, r: -180, tilt: -30, size: 20 },
  { left: 365, top: 285, dx: -141, dy: 74, r: 240, tilt: 40, size: 24 },
  { left: 5, top: 381, dx: 219, dy: -22, r: 72, tilt: 12, size: 28 },
  { left: 125, top: 361, dx: 99, dy: -2, r: -360, tilt: -60, size: 20 },
  { left: 357, top: 393, dx: -133, dy: -34, r: 48, tilt: 8, size: 24 },
  { left: 241, top: 413, dx: -17, dy: -54, r: 180, tilt: 30, size: 28 },
];

type Stage = {
  confetti: Confetti[];
  puddle: string;
  puddleLeft: number;
  dropLeft: number;
  mascot: MarkName;
  mascotColor: string;
  mascotLeft: number;
  mascotTop: number;
  mascotSize: [number, number];
};

const STAGES: Record<"coffee" | "bowl" | "sandwich" | "reward", Stage> = {
  coffee: {
    confetti: ["bean", "leaf", "bean"],
    puddle: "var(--berry-print)",
    puddleLeft: 119,
    dropLeft: 237,
    mascot: "danca",
    mascotColor: "var(--terracotta)",
    mascotLeft: 152,
    mascotTop: 134,
    mascotSize: [234, 238],
  },
  bowl: {
    confetti: ["blueberry", "leaf", "seed-slice"],
    puddle: "var(--terracotta)",
    puddleLeft: 91,
    dropLeft: 209,
    mascot: "garcom",
    mascotColor: "var(--peach)",
    mascotLeft: 97,
    mascotTop: 136,
    mascotSize: [289, 236],
  },
  sandwich: {
    confetti: ["leaf", "seed-slice", "bean"],
    puddle: "var(--berry-print)",
    puddleLeft: 101,
    dropLeft: 219,
    mascot: "walk",
    mascotColor: "#fcf4e2",
    mascotLeft: 117,
    mascotTop: 134,
    mascotSize: [269, 238],
  },
  reward: {
    confetti: ["leaf", "blueberry", "seed-slice", "bean"],
    puddle: "var(--berry-print)",
    puddleLeft: 45,
    dropLeft: 163,
    mascot: "danca",
    mascotColor: "#fcf4e2",
    mascotLeft: 84,
    mascotTop: 146,
    mascotSize: [222, 226],
  },
};

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export function StampIn({ celebration, onDone }: { celebration: Celebration; onDone: () => void }) {
  const { program, added, filled } = celebration;
  const look = lookFor(program);
  const stage = STAGES[filled ? "reward" : look.product];
  const field = filled ? "var(--terracotta)" : look.field;
  const text = filled ? "var(--on-accent)" : look.text;
  const toGo = program.stampsRequired - program.progress;
  const shown = filled ? program.stampsRequired : program.progress;
  const big = program.stampsRequired <= 7;
  const root = useRef<HTMLDivElement>(null);
  const announced = filled
    ? `${capital(look.word)} card full. ${program.reward}.`
    : `${capital(look.word)} stamp added. ${program.progress} of ${program.stampsRequired}.`;

  // Escape closes; focus moves into the overlay and back afterwards.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    root.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDone();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      previous?.focus?.();
    };
  }, [onDone]);

  // Tapping the mascot plays it again, without calling the API.
  const replay = () => {
    const el = root.current;
    if (!el) return;
    el.classList.remove("toca");
    void el.offsetWidth;
    el.classList.add("toca");
  };

  const firstNew = Math.max(0, shown - Math.min(added, shown));

  return (
    <div
      className="tela"
      role="dialog"
      aria-modal="true"
      aria-label={announced}
      style={{ position: "fixed", inset: 0, zIndex: 50, background: field }}
    >
      <div
        ref={root}
        className={`${look.tone === "escuro" && !filled ? "escuro" : "claro"} toca`}
        style={{ position: "absolute", inset: "0", background: field, color: text }}
      >
        <div className="palco">
          {CONFETTI_SPOTS.map((spot, index) => (
            <span
              key={index}
              className="conf"
              aria-hidden="true"
              style={{
                left: `${spot.left}px`,
                top: `${spot.top}px`,
                transform: `rotate(${spot.tilt}deg)`,
                ["--dx" as string]: `${spot.dx}px`,
                ["--dy" as string]: `${spot.dy}px`,
                ["--r" as string]: `${spot.r}deg`,
                ["--d" as string]: `${index * 22}ms`,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed-colour sticker art */}
              <img
                src={`/brand/${stage.confetti[index % stage.confetti.length]}.svg`}
                width={spot.size}
                height={spot.size}
                alt=""
                style={{ display: "block" }}
              />
            </span>
          ))}
          <span className="bate" style={{ position: "absolute", left: "20px", top: filled ? "100px" : "112px" }}>
            {filled ? (
              <Mark name="dfree" width={346} height={104} color={text} />
            ) : (
              <Mark name={added > 1 ? "dm2" : "dm1"} height={152} color={text} />
            )}
          </span>
          <span style={{ position: "absolute", left: `${stage.puddleLeft}px`, top: "338px" }}>
            <svg
              className="poca"
              width="300"
              height="96"
              viewBox="0 0 360 116"
              aria-hidden="true"
              style={{ color: stage.puddle }}
            >
              <path fill="currentColor" d={SPLASH_PATH} />
            </svg>
          </span>
          <span className="cai" style={{ position: "absolute", left: `${stage.dropLeft}px`, top: "322px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- fixed-colour product art */}
            <img src={`/brand/${look.product}.svg`} width={64} height={64} alt="" />
          </span>
          <button
            type="button"
            className="nasce"
            aria-label="Play it again"
            onClick={replay}
            style={{ position: "absolute", left: `${stage.mascotLeft}px`, top: `${stage.mascotTop}px` }}
          >
            <span className="bicho danca">
              <Mark
                name={stage.mascot}
                width={stage.mascotSize[0]}
                height={stage.mascotSize[1]}
                color={stage.mascotColor}
              />
            </span>
          </button>
          {filled ? null : (
            <span className="volta" style={{ position: "absolute", left: "30px", top: "296px" }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- fixed-colour product art */}
              <img src={`/brand/${look.product}.svg`} width={92} height={92} alt="" />
            </span>
          )}
        </div>
        <header
          style={{
            position: "absolute",
            left: "20px",
            right: "20px",
            top: "48px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <Wordmark style={{ paddingTop: "2px" }} />
          <button type="button" className="ib foco" aria-label="Close" onClick={onDone} style={{ marginRight: "-4px" }}>
            <Icon name="close" size={20} />
          </button>
        </header>
        <div
          style={{
            position: "absolute",
            left: "20px",
            right: "20px",
            top: "448px",
            display: "flex",
            flexDirection: "column",
            gap: "18px",
          }}
        >
          <div className="fala" aria-live="polite">
            <span className="sr-only">{announced}</span>
            <h1 className="mov" aria-hidden="true">
              {filled ? (
                <>
                  {capital(rewardWord(program.reward))}’s
                  <br />
                  on us
                </>
              ) : (
                <>
                  {capital(look.word)}’s in.
                  <br />
                  {toGo} to go
                </>
              )}
            </h1>
            <p className="p" style={{ marginTop: "12px" }} aria-hidden="true">
              {filled
                ? `Card full. Show your code and ask for your free ${rewardWord(program.reward)}.`
                : `That makes ${program.progress} of ${program.stampsRequired} on your ${look.word} card.`}
            </p>
          </div>
          <div
            aria-hidden="true"
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              height: "50px",
              margin: "0 -2px",
            }}
          >
            {Array.from({ length: program.stampsRequired }, (_, index) => {
              if (index < shown) {
                const isNew = index >= firstNew;
                return (
                  <span key={index} className={isNew && index === shown - 1 ? "ult" : undefined}>
                    <span
                      className={isNew ? "carimbo" : undefined}
                      style={{
                        display: "grid",
                        animationDelay: isNew ? `${1.25 + (index - firstNew) * 0.12}s` : undefined,
                      }}
                    >
                      <StampSticker size={big ? 46 : 34} tilt={STAMP_TILT[index % STAMP_TILT.length]} />
                    </span>
                  </span>
                );
              }
              const size = big ? 44 : 32;
              return (
                <span
                  key={index}
                  style={{
                    width: `${size}px`,
                    height: `${size}px`,
                    boxSizing: "border-box",
                    border: "2px dashed currentColor",
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                  }}
                >
                  {index === program.stampsRequired - 1 ? <Icon name="gift" size={big ? 22 : 18} /> : null}
                </span>
              );
            })}
          </div>
          <Link className="cta" href="/app/card" style={{ marginTop: "6px" }} onClick={onDone} data-autofocus>
            {filled ? `Get my free ${rewardWord(program.reward)}` : "See my card"}
          </Link>
          <button
            type="button"
            className="brm-btn brm-btn-ghost brm-btn-md"
            onClick={onDone}
            style={{ color: "inherit" }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

/** Shows one celebration at a time, in the order they arrived (coffee, bowl, sandwich). */
export function StampCelebrations() {
  const { celebrations, dismissCelebration } = useCustomer();
  const current = celebrations[0];
  if (!current) return null;
  return (
    <StampIn
      key={`${current.program.id}-${current.program.balance}`}
      celebration={current}
      onDone={dismissCelebration}
    />
  );
}
