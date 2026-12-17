"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/brand/icons";
import { Mark, Wordmark } from "@/components/brand/mark";
import { Wave } from "@/components/brand/wave";
import { time24 } from "@/lib/format";
import { lookFor, rewardWord } from "@/lib/program-look";
import type { ProgramBalance } from "@/lib/types";
import { useCustomer } from "./customer-context";
import { NavCliente } from "./nav-cliente";
import { Poster } from "./poster";
import { PromotionList } from "./promotion-list";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The poster track. Follows the finger 1:1, resists at the ends, and on release projects the
 * velocity and springs to the nearest card, at most one per gesture (03-animacoes.md).
 */
function useCarousel(count: number, index: number, onSettle: (index: number) => void) {
  const track = useRef<HTMLDivElement>(null);
  const x = useRef(0);
  const raf = useRef(0);
  const gesture = useRef<{ x0: number; y0: number; base: number; on: boolean; history: [number, number][] } | null>(
    null,
  );
  const width = () => track.current?.parentElement?.clientWidth ?? 390;

  const place = useCallback((value: number) => {
    x.current = value;
    if (track.current) track.current.style.transform = `translate3d(${value}px,0,0)`;
  }, []);

  const spring = useCallback(
    (target: number, velocity: number) => {
      cancelAnimationFrame(raf.current);
      if (reducedMotion()) return place(target);
      const damping = Math.abs(velocity) > 80 ? 0.84 : 1;
      const omega = (2 * Math.PI) / 0.38;
      let last = performance.now();
      let v = velocity;
      const step = (now: number) => {
        const dt = Math.min(0.032, (now - last) / 1000);
        last = now;
        v += (-omega * omega * (x.current - target) - 2 * damping * omega * v) * dt;
        const next = x.current + v * dt;
        if (Math.abs(next - target) < 0.4 && Math.abs(v) < 8) return place(target);
        place(next);
        raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    },
    [place],
  );

  const goTo = useCallback(
    (next: number, velocity = 0) => {
      spring(-width() * next, velocity);
      onSettle(next);
    },
    [spring, onSettle],
  );

  // Keep the track aligned when the screen size changes.
  useLayoutEffect(() => {
    place(-width() * index);
    const onResize = () => place(-width() * index);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const handlers = {
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      cancelAnimationFrame(raf.current);
      gesture.current = {
        x0: event.clientX,
        y0: event.clientY,
        base: x.current,
        on: false,
        history: [[event.timeStamp, event.clientX]],
      };
    },
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      const g = gesture.current;
      if (!g) return;
      const dx = event.clientX - g.x0;
      if (!g.on) {
        if (Math.abs(dx) < 10) return;
        if (Math.abs(event.clientY - g.y0) > Math.abs(dx)) {
          gesture.current = null;
          return spring(-width() * index, 0);
        }
        g.on = true;
        g.x0 = event.clientX;
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      const w = width();
      const min = -w * (count - 1);
      const band = (overshoot: number) => (overshoot * w * 0.55) / (w + 0.55 * Math.abs(overshoot));
      let next = g.base + event.clientX - g.x0;
      if (next > 0) next = band(next);
      if (next < min) next = min + band(next - min);
      place(next);
      g.history.push([event.timeStamp, event.clientX]);
      if (g.history.length > 5) g.history.shift();
    },
    onPointerUp: () => {
      const g = gesture.current;
      gesture.current = null;
      if (!g) return;
      const first = g.history[0]!;
      const last = g.history[g.history.length - 1]!;
      const velocity = g.on && last[0] > first[0] ? ((last[1] - first[1]) / (last[0] - first[0])) * 1000 : 0;
      const projected = x.current + ((velocity / 1000) * 0.998) / 0.002;
      const w = width();
      const nearest = Math.round(-projected / w);
      const next = Math.max(0, Math.min(count - 1, Math.max(index - 1, Math.min(index + 1, nearest))));
      goTo(next, velocity);
    },
  };
  return { track, handlers, goTo, place };
}

export function HomeScreen({ initialProgram }: { initialProgram?: string }) {
  const { profile, promotions, offline, updatedAt } = useCustomer();
  const programs = profile.member.programs;
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      programs.findIndex((program) => program.id === initialProgram),
    ),
  );
  const { track, handlers, goTo } = useCarousel(programs.length, index, setIndex);
  const current: ProgramBalance | undefined = programs[index];
  const look = current ? lookFor(current) : undefined;
  const ready = (current?.ready ?? 0) > 0;
  const tone = ready ? "claro" : (look?.tone ?? "claro");
  const field = ready ? "var(--terracotta)" : (look?.field ?? "var(--blush)");
  const cta =
    ready && current?.id === "coffee"
      ? "Get my free coffee"
      : ready
        ? `Get my free ${rewardWord(current!.reward)}`
        : "Show my code";

  return (
    <div className="tela cli">
      <div className="rola" style={{ padding: "0 0 108px", gap: "0" }}>
        <section
          className={tone}
          aria-label="Your loyalty cards"
          style={{ position: "relative", height: "636px", overflow: "hidden", background: field }}
        >
          <div className="trk" ref={track} {...handlers} onPointerCancel={handlers.onPointerUp}>
            {programs.map((program, i) => (
              <Poster key={program.id} program={program} hidden={i !== index} />
            ))}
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
              pointerEvents: "none",
            }}
          >
            <Wordmark />
            <Link
              className="foco"
              href="/app/notifications"
              aria-label="Notifications"
              style={{
                pointerEvents: "auto",
                position: "relative",
                width: "44px",
                height: "44px",
                marginRight: "-10px",
                display: "grid",
                placeItems: "center",
                color: "inherit",
              }}
            >
              <Icon name="bell" size={26} />
            </Link>
          </header>
          <div
            role="group"
            aria-label="Choose a card"
            style={{ position: "absolute", left: "12px", top: "98px", display: "flex", gap: "2px" }}
          >
            {programs.map((program, i) => (
              <button
                key={program.id}
                type="button"
                className={i === index ? "seg on" : "seg"}
                aria-pressed={i === index}
                onClick={() => goTo(i)}
              >
                {program.name}
              </button>
            ))}
          </div>
          <Link
            className="cta"
            href="/app/card"
            style={{ position: "absolute", left: "20px", right: "20px", top: "546px" }}
          >
            <Icon name="qr" />
            {cta}
          </Link>
          <Wave />
        </section>

        {offline ? (
          <p
            className="sm"
            role="status"
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "center",
              padding: "12px 20px 0",
              margin: "0",
              fontWeight: "700",
            }}
          >
            <Icon name="wifi" size={20} />
            <span>
              You’re offline.{" "}
              {updatedAt ? `This is your card as of ${time24(updatedAt)}.` : "This is your card as last seen."}
            </span>
          </p>
        ) : null}

        {promotions.length > 0 ? (
          <section style={{ padding: "14px 20px 0" }}>
            <h2 className="tt">On now</h2>
            <PromotionList promotions={promotions} />
          </section>
        ) : null}

        <Link
          className="foco"
          href="/app/menu"
          style={{
            display: "block",
            position: "relative",
            marginTop: "12px",
            color: "var(--on-accent)",
            textDecoration: "none",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a fixed-size cropped still */}
          <img
            src="/photos/banana-acai.jpg"
            alt="Banana açaí with almond, goji and blueberry"
            style={{ display: "block", width: "100%", height: "300px", objectFit: "cover" }}
          />
          <span
            style={{
              position: "absolute",
              left: "20px",
              bottom: "20px",
              background: "#fffaf0",
              borderRadius: "16px",
              padding: "12px 16px",
              transform: "rotate(-2deg)",
              boxShadow: "0 2px 6px rgba(40,38,39,.18)",
            }}
          >
            <span className="st" style={{ display: "block" }}>
              Banana açaí, €9.90
            </span>
            <span className="sm">See the whole menu</span>
          </span>
        </Link>
      </div>
      <div style={{ position: "absolute", left: "0", right: "0", bottom: "0" }}>
        <NavCliente active="home" />
      </div>
    </div>
  );
}

/** StLoading: "Fetching your stamps", with the running mascot on a loop. */
export function HomeLoading() {
  return (
    <div className="tela cli">
      <div className="rola" style={{ padding: "0 0 108px", gap: "0" }}>
        <section
          className="claro"
          style={{ position: "relative", height: "636px", overflow: "hidden", background: "var(--blush)" }}
        >
          <section
            className="pst"
            role="status"
            style={{ position: "absolute", inset: 0, background: "var(--blush)", color: "var(--on-accent)" }}
          >
            <div className="anda" style={{ position: "absolute", left: "52px", top: "164px" }}>
              <span className="bicho corre sempre">
                <Mark name="corre" width={281} height={232} color="var(--terracotta)" />
              </span>
            </div>
            <h1 className="mov" style={{ position: "absolute", left: "20px", top: "400px" }}>
              Fetching
              <br />
              your stamps
            </h1>
          </section>
          <header style={{ position: "absolute", left: "20px", right: "20px", top: "48px" }}>
            <Wordmark />
          </header>
          <Wave />
        </section>
      </div>
    </div>
  );
}
