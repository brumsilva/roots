"use client";

import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/brand/icons";
import { StampSticker } from "@/components/brand/stamps";
import { Wave } from "@/components/brand/wave";
import { Badge } from "@/components/ui/bramble";
import { euroCents } from "@/lib/format";
import { lookFor } from "@/lib/program-look";
import type { Allergen, Product } from "@/lib/types";
import { useCustomer } from "./customer-context";
import { NavCliente } from "./nav-cliente";

const ALLERGEN_LABEL: Record<Allergen, string> = {
  gluten: "Gluten",
  milk: "Milk",
  eggs: "Eggs",
  nuts: "Nuts",
  peanuts: "Peanuts",
  soya: "Soya",
  sesame: "Sesame",
  fish: "Fish",
  crustaceans: "Crustaceans",
  molluscs: "Molluscs",
  celery: "Celery",
  mustard: "Mustard",
  sulphites: "Sulphites",
  lupin: "Lupin",
};
export { ALLERGEN_LABEL };

/** design-handoff/source/Produto: photo, price sticker, the stamp it earns and allergens. */
export function ProductScreen({ product }: { product: Product }) {
  const { profile } = useCustomer();
  const program = profile.member.programs.find((item) => item.id === product.programId);
  const shown = program ? (program.ready > 0 ? program.stampsRequired : program.progress) : 0;

  return (
    <div className="tela cli">
      <div className="rola" style={{ paddingTop: "0" }}>
        <div className="fixo" style={{ margin: "0 -20px", position: "relative" }}>
          {product.imageUrl ? (
            <Image
              src={product.imageUrl}
              alt={product.photoAlt ?? ""}
              width={430}
              height={372}
              sizes="(max-width: 430px) 100vw, 430px"
              priority
              style={{ display: "block", width: "100%", height: "372px", objectFit: "cover" }}
            />
          ) : (
            <div style={{ height: "220px", background: "var(--peach)" }} />
          )}
          <Wave />
          <Link
            className="ib foco"
            href="/app/menu"
            aria-label="Back to menu"
            style={{ position: "absolute", left: "20px", top: "56px" }}
          >
            <Icon name="back" size={24} />
          </Link>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "16px" }}>
          <h1 className="dm" style={{ fontSize: "40px" }}>
            {product.name}
          </h1>
          <span
            className="tt num"
            style={{
              flex: "none",
              background: "var(--terracotta)",
              color: "var(--on-accent)",
              padding: "8px 14px",
              borderRadius: "12px",
              transform: "rotate(4deg)",
              boxShadow: "var(--shadow-sticker)",
            }}
          >
            {euroCents(product.priceCents)}
          </span>
        </div>
        {product.soldOut ? (
          <div>
            <Badge tone="blush">Sold out today</Badge>
          </div>
        ) : null}
        {product.description ? <p className="p">{product.description}</p> : null}
        {program ? (
          <div
            style={{
              background: "var(--berry-print)",
              color: "#fcf4e2",
              borderRadius: "28px",
              padding: "16px 18px",
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <p className="st">
              Earns 1 {lookFor(program).word} stamp.{" "}
              {program.ready > 0
                ? "Your free one is ready."
                : `You have ${program.progress} of ${program.stampsRequired}.`}
            </p>
            <div className="mini" role="img" aria-label={`${shown} of ${program.stampsRequired} stamps`}>
              {Array.from({ length: program.stampsRequired }, (_, index) =>
                index < shown ? (
                  <StampSticker key={index} size={34} />
                ) : (
                  <span key={index} className="vz" style={{ width: "32px", height: "32px" }} />
                ),
              )}
            </div>
          </div>
        ) : null}
        <section>
          <h2 className="st">Allergens</h2>
          <p className="p mu">
            {product.allergens.length > 0
              ? `Contains ${product.allergens.map((a) => ALLERGEN_LABEL[a].toLowerCase()).join(", ")}. Ask the team if you’re not sure.`
              : "Not confirmed yet. Please ask the team before you order."}
          </p>
        </section>
        <p className="sm mu">Order and pay at the counter.</p>
      </div>
      <NavCliente active="menu" />
    </div>
  );
}
