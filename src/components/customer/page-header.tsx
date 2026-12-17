import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/brand/icons";
import { Mark, type MarkName } from "@/components/brand/mark";
import { Wave } from "@/components/brand/wave";

/**
 * The coloured poster header of the inner customer screens (`.cab` in the handoff):
 * back link or label on the left, a mascot standing on the wave, big title and a line.
 */
export function PageHeader({
  field,
  tone = "claro",
  back,
  backButton,
  label,
  mascot,
  title,
  line,
  height = 116,
  children,
}: {
  field: string;
  tone?: "claro" | "escuro";
  back?: { href: Route; label: string; text: string };
  /** Same look as `back`, for in-place steps (the counter) that go back without navigating. */
  backButton?: { label: string; text: string; onClick: () => void };
  label?: ReactNode;
  mascot: { name: MarkName; width: number; height: number; color: string; motion?: "flutua" | "danca" | "corre" };
  title: ReactNode;
  line?: ReactNode;
  height?: number;
  children?: ReactNode;
}) {
  return (
    <header className={`cab ${tone}`} style={{ background: field }}>
      <div className="cab-l" style={{ height: `${height}px` }}>
        <div>
          {back ? (
            <div style={{ display: "flex", alignItems: "center", gap: "12px", color: "inherit" }}>
              <Link className="ib foco" href={back.href} aria-label={back.label}>
                <Icon name="back" size={24} />
              </Link>
              <span className="st">{back.text}</span>
            </div>
          ) : backButton ? (
            <div style={{ display: "flex", alignItems: "center", gap: "12px", color: "inherit" }}>
              <button type="button" className="ib foco" aria-label={backButton.label} onClick={backButton.onClick}>
                <Icon name="back" size={24} />
              </button>
              <span className="st">{backButton.text}</span>
            </div>
          ) : (
            label
          )}
        </div>
        <div className="cab-m anda">
          <span className={mascot.motion ? `bicho ${mascot.motion}` : "bicho"}>
            <Mark name={mascot.name} width={mascot.width} height={mascot.height} color={mascot.color} />
          </span>
        </div>
      </div>
      <h1 className="dm">{title}</h1>
      {line ? (
        <p className="p" style={{ marginTop: "10px" }}>
          {line}
        </p>
      ) : null}
      {children}
      <Wave />
    </header>
  );
}
