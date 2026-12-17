import type { Route } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/brand/icons";

// design-handoff/source/NavCliente: the floating ink pill, active tab in peach.
const TABS: { key: Tab; href: Route; label: string; icon: IconName }[] = [
  { key: "home", href: "/app", label: "Home", icon: "home" },
  { key: "menu", href: "/app/menu", label: "Menu", icon: "cup" },
  { key: "card", href: "/app/card", label: "Card", icon: "qr" },
  { key: "rewards", href: "/app/rewards", label: "Rewards", icon: "gift" },
  { key: "you", href: "/app/you", label: "You", icon: "user" },
];

export type Tab = "home" | "menu" | "card" | "rewards" | "you";

export function NavCliente({ active }: { active: Tab }) {
  return (
    <div className="barra">
      <nav className="navp" aria-label="Main">
        <div>
          {TABS.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              className={tab.key === active ? "nt foco on" : "nt foco"}
              aria-current={tab.key === active ? "page" : undefined}
            >
              <Icon name={tab.icon} />
              {tab.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
