import type { Metadata, Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { Mark } from "@/components/brand/mark";
import { Wave } from "@/components/brand/wave";
import { WebHeader } from "@/components/web/web-header";

export const metadata: Metadata = {
  title: { absolute: "Roots Café Club" },
  description:
    "Ten coffees, the next one’s on us. Collect stamps on coffee, açaí bowls and sandwiches at Roots, Dublin.",
};

const FEATURES = [
  { title: "It lives in your wallet", line: "Add the card to Apple Wallet or Google Wallet, or open it on the web." },
  { title: "Three cards, one code", line: "Coffee, bowls and sandwiches each collect their own stamps." },
  { title: "You’re in charge", line: "Offers and reminders are off until you turn them on." },
];

const CARDS = [
  { photo: "/photos/latte.jpg", title: "10 coffees", reward: "1 regular coffee, free" },
  { photo: "/photos/house-acai.jpg", title: "7 bowls", reward: "1 small açaí, free" },
  { photo: "/photos/hot-sandwich.jpg", title: "6 sandwiches", reward: "1 small açaí, free" },
];

/** design-handoff/source/WebHome */
export default function WebHome() {
  return (
    <div className="pag claro" style={{ display: "block" }}>
      <div style={{ position: "relative", background: "var(--blush)", overflow: "hidden", color: "var(--on-accent)" }}>
        <div style={{ maxWidth: "1180px", margin: "0 auto", padding: "0 24px 76px" }}>
          <WebHeader>
            <Link
              href="/join?mode=signin"
              className="brm-btn brm-btn-ghost brm-btn-md lk"
              style={{ color: "var(--on-accent)" }}
            >
              Sign in
            </Link>
            <Link
              href={"/staff/login" as Route}
              className="brm-btn brm-btn-ghost brm-btn-md lk"
              style={{ color: "var(--on-accent)" }}
            >
              Team
            </Link>
          </WebHeader>
          <section className="duo" style={{ alignItems: "center", padding: "40px 0 24px" }}>
            <div
              style={{
                flex: "1 1 420px",
                display: "flex",
                flexDirection: "column",
                gap: "24px",
                alignItems: "flex-start",
              }}
            >
              <h1
                className="dl"
                style={{ fontSize: "clamp(56px, 9vw, 88px)", lineHeight: "0.955", letterSpacing: "-.02em" }}
              >
                Ten coffees, the next one’s on us
              </h1>
              <p className="p" style={{ fontSize: "18px", lineHeight: "28px", maxWidth: "460px" }}>
                Keep your card on your phone, collect a stamp with every coffee, açaí bowl or sandwich, and come back
                for the free one.
              </p>
              <Link href="/join" className="brm-btn brm-btn-primary brm-btn-md lk">
                Get my card
              </Link>
            </div>
            <div style={{ flex: "1 1 320px", display: "grid", placeItems: "center" }}>
              <div className="anda" style={{ maxWidth: "100%" }}>
                <span className="bicho corre" style={{ display: "block", maxWidth: "100%" }}>
                  <Mark
                    name="corre"
                    width={485}
                    height={400}
                    color="var(--berry-print)"
                    style={{ maxWidth: "100%", height: "auto", aspectRatio: "485 / 400" }}
                  />
                </span>
              </div>
            </div>
          </section>
        </div>
        <Wave />
      </div>
      <main style={{ maxWidth: "1180px", margin: "0 auto", padding: "36px 24px 64px", color: "var(--ink)" }}>
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))",
            gap: "24px",
          }}
        >
          {FEATURES.map((feature) => (
            <div key={feature.title}>
              <h2 className="tt">{feature.title}</h2>
              <p className="p mu" style={{ marginTop: "6px" }}>
                {feature.line}
              </p>
            </div>
          ))}
        </section>
        <section style={{ marginTop: "48px" }}>
          <h2 className="dm">What you collect</h2>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))",
              gap: "24px",
              marginTop: "24px",
            }}
          >
            {CARDS.map((card) => (
              <article key={card.title} style={{ display: "flex", gap: "16px", alignItems: "center" }}>
                <Image
                  className="disco"
                  src={card.photo}
                  alt=""
                  width={128}
                  height={128}
                  sizes="128px"
                  style={{ width: "128px", height: "128px" }}
                />
                <div>
                  <h3 className="tt">{card.title}</h3>
                  <p className="p mu">{card.reward}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
        <p className="sm mu" style={{ marginTop: "56px" }}>
          Roots, 30 Drury Street, Dublin. Stamps don’t expire.
        </p>
      </main>
    </div>
  );
}
