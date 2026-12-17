import type { ReactNode } from "react";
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
