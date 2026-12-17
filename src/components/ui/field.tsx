import { type InputHTMLAttributes, useId } from "react";

/** `.campo` label + `.inp` input, with the error tied to it by aria-describedby (01-design-system.md). */
export function Field({
  label,
  error,
  hint,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null; hint?: string }) {
  const id = useId();
  const described = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}>
      <label className="campo">
        {label}
        <input className="inp" aria-invalid={error ? true : undefined} aria-describedby={described} {...input} />
      </label>
      {hint ? (
        <p className="sm mu" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {error ? (
        <p className="err" role="alert" id={`${id}-err`}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
