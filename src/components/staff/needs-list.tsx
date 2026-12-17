import type { Route } from "next";
import Link from "next/link";
import { Icon, type IconName } from "@/components/brand/icons";

export type NeedsRow = { icon: IconName; field: string; title: string; detail: string; href: string; action: string };

/** The "Needs you" / "Before you open" card on Overview. */
export function NeedsList({ rows }: { rows: NeedsRow[] }) {
  return (
    <div className="card" style={{ padding: "6px 20px" }}>
      {rows.map((row) => (
        <div key={row.title} className="li" style={{ padding: "14px 0" }}>
          <span className="av" style={{ background: row.field }} aria-hidden="true">
            <Icon name={row.icon} size={20} />
          </span>
          <div style={{ flex: "1 1 160px" }}>
            <h3 className="st">{row.title}</h3>
            <p className="sm mu">{row.detail}</p>
          </div>
          <Link
            href={row.href as Route}
            className="brm-btn brm-btn-secondary brm-btn-sm lk"
            style={{ minHeight: "44px" }}
          >
            {row.action}
          </Link>
        </div>
      ))}
    </div>
  );
}
