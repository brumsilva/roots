"use client";

import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/brand/icons";
import { Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import { euroCents } from "@/lib/format";
import type { Product } from "@/lib/types";

const CATEGORIES: { key: string; label: string; program: string | null | undefined }[] = [
  { key: "all", label: "All", program: undefined },
  { key: "bowl", label: "Bowls", program: "bowl" },
  { key: "coffee", label: "Coffee", program: "coffee" },
  { key: "sandwich", label: "Sandwiches", program: "sandwich" },
];
const CATEGORY_OF: Record<string, string> = { bowl: "Bowls", coffee: "Coffee", sandwich: "Sandwiches" };

/** design-handoff/source/PainelProdutos. The switch is "sold out", so the team can flip it fast. */
export function ProductsScreen({
  initial,
  programNames,
  recipes,
}: {
  initial: Product[];
  programNames: Record<string, string>;
  recipes: Record<string, string>;
}) {
  const [products, setProducts] = useState(initial);
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  const program = CATEGORIES.find((c) => c.key === category)?.program;
  const rows = products.filter(
    (p) =>
      (program === undefined || p.programId === program) && p.name.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const toggle = async (product: Product, available: boolean) => {
    setError(null);
    setProducts((all) => all.map((p) => (p.id === product.id ? { ...p, soldOut: !available } : p)));
    try {
      const saved = await api<Product>(`/api/staff/products/${product.id}`, {
        method: "PATCH",
        body: { soldOut: !available },
      });
      setProducts((all) => all.map((p) => (p.id === saved.id ? saved : p)));
    } catch (failure) {
      setProducts((all) => all.map((p) => (p.id === product.id ? product : p)));
      setError(failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER);
    }
  };

  return (
    <>
      <div className="topo">
        <div className="ch" role="group" aria-label="Category">
          {CATEGORIES.map((c) => (
            <Chip key={c.key} tone="neutral" selected={category === c.key} onToggle={() => setCategory(c.key)}>
              {c.label}
            </Chip>
          ))}
        </div>
        <label style={{ flex: "0 1 280px", position: "relative", display: "block" }}>
          <span style={{ position: "absolute", left: "14px", top: "12px" }}>
            <Icon name="search" size={20} />
          </span>
          <input
            className="inp"
            type="search"
            aria-label="Find a product"
            placeholder="Find a product"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: "44px" }}
          />
        </label>
      </div>
      {error ? (
        <p className="aviso sm" role="alert">
          {error}
        </p>
      ) : null}
      {rows.length ? (
        <div className="tw">
          <table className="tb" style={{ minWidth: "900px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "27%" }}>
                  Product
                </th>
                <th scope="col" style={{ width: "10%" }}>
                  Price
                </th>
                <th scope="col" style={{ width: "16%" }}>
                  Earns on
                </th>
                <th scope="col" style={{ width: "30%" }}>
                  Uses from stock
                </th>
                <th scope="col" style={{ width: "17%" }}>
                  In the app
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                      {p.imageUrl ? (
                        <Image className="foto" src={p.imageUrl} alt="" width={64} height={64} />
                      ) : (
                        <span className="foto" style={{ width: "64px", height: "64px", background: "var(--line)" }} />
                      )}
                      <div>
                        <Link
                          className="foco"
                          href={`/staff/products/${p.id}` as Route}
                          style={{ color: "inherit", display: "block" }}
                        >
                          {p.name}
                        </Link>
                        <span className="sm mu" style={{ display: "block", fontWeight: "400" }}>
                          {p.onMenu ? (CATEGORY_OF[p.programId ?? ""] ?? "Other") : "Off the menu"}
                        </span>
                      </div>
                    </div>
                  </th>
                  <td className="num">{euroCents(p.priceCents)}</td>
                  <td>{p.programId ? (programNames[p.programId] ?? p.programId) : "Nothing"}</td>
                  <td className="mu">{recipes[p.id] ?? "Nothing linked yet"}</td>
                  <td>
                    <label style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      <input
                        className="sw"
                        type="checkbox"
                        role="switch"
                        aria-label={`Show ${p.name} in the app`}
                        checked={!p.soldOut}
                        disabled={!p.onMenu}
                        onChange={(e) => void toggle(p, e.target.checked)}
                      />
                      <span className="sm">{!p.onMenu ? "Off the menu" : p.soldOut ? "Sold out" : "On the menu"}</span>
                    </label>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="p">No product with that name. Try another word or go back to “All”.</p>
      )}
      <p className="sm mu" style={{ maxWidth: "720px" }}>
        When an ingredient runs out in a stock count, the product is marked sold out by itself. Changing a price here
        doesn’t change the till.
      </p>
    </>
  );
}
