import type { Route } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/brand/icons";

// design-handoff/source/NavBalcao: the counter's four tabs on the dark pill.
const TABS: { key: CounterTab; href: Route; label: string; icon: IconName }[] = [
  { key: "scan", href: "/staff/counter" as Route, label: "Scan", icon: "scan" },
  { key: "tasks", href: "/staff/counter/tasks" as Route, label: "Tasks", icon: "list" },
  { key: "stock", href: "/staff/counter/stock" as Route, label: "Stock", icon: "box" },
  { key: "more", href: "/staff/counter/more" as Route, label: "More", icon: "more" },
];

export type CounterTab = "scan" | "tasks" | "stock" | "more";

export function NavBalcao({ active }: { active: CounterTab }) {
  return (
    <div className="barra">
      <nav className="navp" aria-label="Main">
        <div style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))", border: "2px solid #4b4849" }}>
          {TABS.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              className={tab.key === active ? "nt foco on" : "nt foco"}
              aria-current={tab.key === active ? "page" : undefined}
            >
              <Icon name={tab.icon} size={22} />
              {tab.label}
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}
