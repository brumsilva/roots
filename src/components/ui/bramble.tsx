import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/cx";
import { Mark } from "../brand/mark";

// React versions of design-handoff/source/ds/bramble/components/bundle.js. Same markup and classes.

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
  size?: "md" | "sm";
};

export function Button({ variant = "secondary", size = "md", className, type = "button", ...rest }: ButtonProps) {
  return <button type={type} {...rest} className={cx("brm-btn", `brm-btn-${variant}`, `brm-btn-${size}`, className)} />;
}

type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onToggle"> & {
  tone?: "neutral" | "peach";
  selected?: boolean;
  onToggle?: (next: boolean) => void;
};

export function Chip({
  tone = "neutral",
  selected = false,
  onToggle,
  onClick,
  className,
  children,
  ...rest
}: ChipProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cx("brm-chip", `brm-chip-${tone}`, selected && "is-selected", className)}
      aria-pressed={selected}
      onClick={(event) => {
        onToggle?.(!selected);
        onClick?.(event);
      }}
    >
      {selected ? (
        <span className="brm-chip-tick" aria-hidden="true">
          ✓
        </span>
      ) : null}
      {children}
    </button>
  );
}

export function Badge({
  tone = "berry",
  sticker,
  className,
  children,
}: {
  tone?: "berry" | "soft" | "peach" | "blush";
  sticker?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={cx("brm-badge", `brm-badge-${tone}`, sticker && "brm-badge-sticker", className)}>{children}</span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="brm-empty">
      <Mark name="zen" width={148} height={120} color="var(--berry)" />
      <h3 className="brm-empty-title">{title}</h3>
      {description ? <p className="brm-empty-desc">{description}</p> : null}
      {action ? <div className="brm-empty-action">{action}</div> : null}
    </div>
  );
}
