"use client";

import { type InputHTMLAttributes, useId, useState } from "react";

const EYE = "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z";
const EYE_OFF =
  "M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.3 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2";

/**
 * `.campo` label + `.inp` input, with the error tied to it by aria-describedby (01-design-system.md).
 * A password field has an eye button to show what was typed and hide it again.
 */
export function Field({
  label,
  error,
  hint,
  type,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null; hint?: string }) {
  const id = useId();
  const [revealed, setRevealed] = useState(false);
  const password = type === "password";
  const described = [error ? `${id}-err` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  const field = (
    <input
      className="inp"
      type={password && revealed ? "text" : type}
      aria-invalid={error ? true : undefined}
      aria-describedby={described}
      {...(password ? { autoCapitalize: "none", spellCheck: false } : {})}
      {...input}
      style={password ? { paddingRight: "52px", ...input.style } : input.style}
    />
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}>
      <label className="campo">
        {label}
        {password ? <span style={{ position: "relative", display: "block" }}>{field}</span> : field}
      </label>
      {password ? (
        // Outside the label so tapping it doesn't focus the field twice; placed over the input's end.
        <button
          type="button"
          className="foco"
          aria-label={revealed ? "Hide what you typed" : "Show what you typed"}
          aria-pressed={revealed}
          onClick={() => setRevealed((open) => !open)}
          style={{
            alignSelf: "flex-end",
            marginTop: "-52px",
            marginBottom: "4px",
            width: "48px",
            height: "48px",
            display: "grid",
            placeItems: "center",
            background: "none",
            border: 0,
            color: "var(--ink-muted)",
            cursor: "pointer",
            position: "relative",
          }}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={revealed ? EYE_OFF : EYE} />
          </svg>
        </button>
      ) : null}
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
