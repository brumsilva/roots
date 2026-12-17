import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/brand/icons";
import { Mark, type MarkName } from "@/components/brand/mark";
import { Wave } from "@/components/brand/wave";

/** The panel's poster header (`.cabp`): title and line on the left, actions, a mascot on the wave. */
export function PanelHeader({
  field,
  tone = "claro",
  title,
  line,
  actions,
  mascot,
  top,
}: {
  field: string;
  tone?: "claro" | "escuro";
  title: ReactNode;
  line?: ReactNode;
  actions?: ReactNode;
  mascot?: { name: MarkName; width: number; height: number; color: string; motion?: "danca" | "flutua" | "corre" };
  top?: ReactNode;
}) {
  return (
    <header className={`cabp ${tone}`} style={{ background: field }}>
      <div style={{ flex: "1 1 360px" }}>
        {top}
        <h1 className="dm">{title}</h1>
        {line ? (
          <p className="p" style={{ marginTop: "10px" }}>
            {line}
          </p>
        ) : null}
      </div>
      {actions ? <div className="ch">{actions}</div> : null}
      {mascot ? (
        <div className="bi anda">
          <span className={mascot.motion ? `bicho ${mascot.motion}` : "bicho"}>
            <Mark name={mascot.name} width={mascot.width} height={mascot.height} color={mascot.color} />
          </span>
        </div>
      ) : null}
      <Wave />
    </header>
  );
}

/** The "‹ Customers" link above a panel title. */
export function PanelBack({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      className="foco"
      href={href as Route}
      style={{
        display: "inline-flex",
        gap: "8px",
        alignItems: "center",
        minHeight: "44px",
        color: "inherit",
        fontWeight: "700",
        textDecoration: "none",
        marginBottom: "8px",
      }}
    >
      <Icon name="back" size={20} />
      {children}
    </Link>
  );
}
