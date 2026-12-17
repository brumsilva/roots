import type { ReactNode } from "react";
import { Mark } from "@/components/brand/mark";
import { Wave } from "@/components/brand/wave";

/**
 * Blush poster with the big ROOTS and the walking mascot over a cream sheet
 * (BoasVindas, SignIn). `big` is the first step; the form steps use the smaller logo.
 */
export function AuthShell({
  big = false,
  tagline,
  children,
}: {
  big?: boolean;
  tagline?: string;
  children: ReactNode;
}) {
  const [w, h, mw, mh, left, top] = big ? [331, 88, 165, 146, 33, -30] : [222, 59, 111, 98, 22, -20];
  return (
    <div className="tela cli" style={{ background: "var(--blush)", color: "var(--on-accent)" }}>
      <div
        style={{
          flex: "1 1 auto",
          minHeight: "0",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "24px",
          paddingTop: big ? "40px" : "16px",
        }}
      >
        <div
          role="img"
          aria-label="Roots"
          style={{
            position: "relative",
            width: `${w}px`,
            height: `${h}px`,
            margin: big ? "32px 0 30px" : "21px 0 20px",
          }}
        >
          <Mark name="wordm" width={w} height={h} color="var(--on-accent)" />
          <Mark
            name="walk"
            width={mw}
            height={mh}
            color="var(--berry-print)"
            style={{ position: "absolute", left: `${left}px`, top: `${top}px` }}
          />
        </div>
        {tagline ? (
          <p className="hand" style={{ transform: "rotate(-2deg)", alignSelf: "flex-end", marginRight: "32px" }}>
            {tagline}
          </p>
        ) : null}
      </div>
      <section
        style={{
          position: "relative",
          flex: "none",
          background: "var(--surface)",
          color: "var(--ink)",
          padding: "12px 20px 28px",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        <Wave style={{ top: "-27px", bottom: "auto" }} />
        {children}
      </section>
    </div>
  );
}

/** "Continue with Apple / Google", shown only once that sign-in is set up (06-decisoes-abertas). */
export function SocialButtons({ apple, google }: { apple: boolean; google: boolean }) {
  return (
    <>
      {apple ? (
        <a
          href="/api/customer/auth/oauth/apple"
          className="brm-btn brm-btn-secondary brm-btn-md lk"
          style={{ width: "100%", minHeight: "52px", background: "#282627", color: "#fcf4e2" }}
        >
          Continue with Apple
        </a>
      ) : null}
      {google ? (
        <a
          href="/api/customer/auth/oauth/google"
          className="brm-btn brm-btn-secondary brm-btn-md lk"
          style={{ width: "100%", minHeight: "52px", background: "#fffaf0" }}
        >
          Continue with Google
        </a>
      ) : null}
    </>
  );
}
