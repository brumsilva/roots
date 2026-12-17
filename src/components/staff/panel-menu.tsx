"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Icon, type IconName } from "@/components/brand/icons";
import { Mark } from "@/components/brand/mark";
import { api } from "@/lib/api-client";
import type { StaffRole } from "@/lib/types";

const ITEMS: { href: string; label: string; icon: IconName; ownerOnly?: boolean }[] = [
  { href: "/staff", label: "Overview", icon: "grid" },
  { href: "/staff/customers", label: "Customers", icon: "user" },
  { href: "/staff/loyalty", label: "Loyalty", icon: "gift" },
  { href: "/staff/messages", label: "Notifications", icon: "bell" },
  { href: "/staff/offers", label: "Offers", icon: "tag" },
  { href: "/staff/products", label: "Products", icon: "cup" },
  { href: "/staff/stock", label: "Stock", icon: "box" },
  { href: "/staff/team", label: "Team", icon: "users" },
  { href: "/staff/activity", label: "Activity", icon: "list" },
  { href: "/staff/settings", label: "Settings", icon: "settings", ownerOnly: true },
];

const ROLE: Record<StaffRole, string> = { owner: "Owner", manager: "Manager", barista: "Barista" };

/** design-handoff/source/MenuPainel. Settings only shows for owners (04-regras-e-api.md, Papéis). */
export function PanelMenu({ name, role, location }: { name: string | null; role: StaffRole; location: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? "Team";
  const initials =
    `${parts[0]?.charAt(0) ?? ""}${parts.length > 1 ? parts.at(-1)!.charAt(0) : ""}`.toUpperCase() || "?";
  const active = (href: string) => (href === "/staff" ? pathname === href : pathname.startsWith(href));

  return (
    <div
      style={{
        boxSizing: "border-box",
        fontFamily: "var(--font-sans)",
        color: "var(--surface)",
        background: "var(--ink)",
        minHeight: "100%",
        padding: "32px 16px 24px",
        display: "flex",
        flexDirection: "column",
        gap: "24px",
      }}
    >
      <div style={{ padding: "0 14px" }}>
        <div role="img" aria-label="Roots">
          <Mark name="word" width={139} height={37} color="var(--surface)" />
        </div>
        <p className="sm" style={{ marginTop: "8px" }}>
          {location}
        </p>
      </div>
      <nav aria-label="Dashboard" style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
        {ITEMS.filter((item) => !item.ownerOnly || role === "owner").map((item) => (
          <Link
            key={item.href}
            href={item.href as Route}
            className={active(item.href) ? "mi on foco" : "mi foco"}
            aria-current={active(item.href) ? "page" : undefined}
          >
            <Icon name={item.icon} size={20} />
            {item.label}
          </Link>
        ))}
      </nav>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "12px",
          padding: "16px 14px 0",
          borderTop: "2px solid #4b4849",
        }}
      >
        <span className="av" style={{ background: "var(--blush)" }} aria-hidden="true">
          {initials}
        </span>
        <div style={{ flex: "1" }}>
          <p className="st">{first}</p>
          <p className="sm">{ROLE[role]}</p>
        </div>
        <button
          type="button"
          className="ib foco"
          aria-label="Sign out"
          onClick={async () => {
            await api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
            router.replace("/staff/login" as Route);
            router.refresh();
          }}
        >
          <Icon name="signOut" size={20} />
        </button>
      </div>
    </div>
  );
}
