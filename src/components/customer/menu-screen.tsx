"use client";

import Image from "next/image";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { Wordmark } from "@/components/brand/mark";
import { Badge, Chip } from "@/components/ui/bramble";
import { euroCents } from "@/lib/format";
import { lookFor } from "@/lib/program-look";
import type { Product } from "@/lib/types";
import { useCustomer } from "./customer-context";
import { NavCliente } from "./nav-cliente";
import { PageHeader } from "./page-header";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "bowl", label: "Bowls" },
  { key: "coffee", label: "Coffee" },
  { key: "sandwich", label: "Sandwiches" },
] as const;

/** design-handoff/source/Cardapio. UI-03: pick here, order at the counter. */
export function MenuScreen({
  products,
  loading = false,
}: {
  products: Product[];
  loading?: boolean;
}) {
  const { profile } = useCustomer();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const shown =
    filter === "all"
      ? products
      : products.filter((product) => product.programId === filter);
  const programs = profile.member.programs;

  return (
    <div className="tela cli">
      <div className="rola" style={{ gap: "16px" }}>
        <PageHeader
          field="var(--peach)"
          label={<Wordmark style={{ paddingTop: "2px" }} />}
          mascot={{
            name: "garcom",
            width: 152,
            height: 124,
            color: "var(--berry-print)",
          }}
          height={124}
          title="Menu"
          line="Pick here, order at the counter."
        />
        <div
          role="group"
          aria-label="Filter the menu"
          className="chips"
          style={{
            display: "flex",
            gap: "8px",
            overflowX: "auto",
            scrollbarWidth: "none",
            margin: "0 -20px",
            padding: "4px 20px",
          }}
        >
          {FILTERS.map((item) => (
            <Chip
              key={item.key}
              tone="neutral"
              selected={filter === item.key}
              onToggle={() => setFilter(item.key)}
            >
              {item.label}
            </Chip>
          ))}
        </div>
        <div aria-busy={loading}>
          {shown.map((product) => {
            const program = programs.find(
              (item) => item.id === product.programId,
            );
            return (
              <Link
                key={product.id}
                className="li foco"
                href={`/app/menu/${product.slug}` as Route}
                style={{
                  textDecoration: "none",
                  color: "inherit",
                  gap: "18px",
                  padding: "16px 4px",
                }}
              >
                {product.imageUrl ? (
                  <Image
                    className="disco"
                    src={product.imageUrl}
                    alt=""
                    width={84}
                    height={84}
                    sizes="84px"
                  />
                ) : (
                  <span
                    className="disco"
                    style={{ background: "var(--blush)" }}
                  />
                )}
                <div style={{ flex: "1", minWidth: "0" }}>
                  <h2 className="st">{product.name}</h2>
                  <p className="sm mu">
                    {product.summary ?? product.description}
                  </p>
                  <div
                    style={{
                      display: "flex",
                      gap: "10px",
                      alignItems: "center",
                      marginTop: "6px",
                    }}
                  >
                    <span className="st num">
                      {euroCents(product.priceCents)}
                    </span>
                    {product.soldOut ? (
                      <Badge tone="blush">Sold out</Badge>
                    ) : program ? (
                      <span className="sm">
                        1 {lookFor(program).word} stamp
                      </span>
                    ) : null}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        {shown.length === 0 && !loading ? (
          <p className="p mu">Nothing here today. Ask the team what’s fresh.</p>
        ) : null}
      </div>
      <NavCliente active="menu" />
    </div>
  );
}
