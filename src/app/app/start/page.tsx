import type { Metadata } from "next";
import Link from "next/link";
import { Mark } from "@/components/brand/mark";
import { SocialButtons } from "@/components/onboarding/auth-shell";
import { socialSignIn } from "@/server/social-sign-in";

export const metadata: Metadata = { title: "Welcome" };

/** design-handoff/source/Abertura: the first screen of the app. */
export default function StartPage() {
  const social = socialSignIn();
  return (
    <div className="tela cli" style={{ background: "var(--blush)", color: "var(--on-accent)" }}>
      <div
        role="img"
        aria-label="Roots"
        style={{
          flex: "1 1 auto",
          position: "relative",
          minHeight: "0",
          transform: "scale(.86) translateY(-8px)",
          transformOrigin: "50% 0",
        }}
      >
        <Mark
          name="lr"
          width={178}
          height={218}
          color="var(--mauve)"
          style={{ position: "absolute", left: "16px", top: "64px", transform: "rotate(-3deg)" }}
        />
        <span className="chuta" style={{ position: "absolute", left: "10px", top: "296px" }}>
          <Mark name="lo" width={128} height={172} color="#fcf4e2" />
        </span>
        <Mark
          name="lt"
          width={136}
          height={172}
          color="var(--terracotta)"
          style={{ position: "absolute", left: "126px", top: "304px", transform: "rotate(2deg)" }}
        />
        <Mark
          name="ls"
          width={132}
          height={172}
          color="#fcf4e2"
          style={{ position: "absolute", left: "248px", top: "296px", transform: "rotate(4deg)" }}
        />
        <div className="anda" style={{ position: "absolute", left: "92px", top: "56px" }}>
          <span className="bicho">
            <Mark name="walk" width={289} height={256} color="var(--berry-print)" />
          </span>
        </div>
      </div>
      <section style={{ flex: "none", padding: "0 20px 24px", display: "flex", flexDirection: "column", gap: "12px" }}>
        <h1 className="mov">
          Ten coffees.
          <br />
          Next one’s free.
        </h1>
        <p className="p" style={{ marginBottom: "4px" }}>
          Bowls and sandwiches count too.
        </p>
        <SocialButtons {...social} />
        <Link
          href="/app/join"
          className="brm-btn brm-btn-primary brm-btn-md lk"
          style={{ width: "100%", minHeight: "52px" }}
        >
          Sign up with email
        </Link>
        <Link
          href="/app/sign-in"
          className="brm-btn brm-btn-ghost brm-btn-md lk"
          style={{ width: "100%", color: "var(--on-accent)" }}
        >
          I already have a card
        </Link>
      </section>
    </div>
  );
}
