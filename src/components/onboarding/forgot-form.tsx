"use client";

import { type FormEvent, useState } from "react";
import { PageHeader } from "@/components/customer/page-header";
import { Field } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api-client";

/** design-handoff/source/Forgot and StSent. The answer is the same whether or not the email has an account. */
export function ForgotForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email.");
    setBusy(true);
    setError(null);
    try {
      await api("/api/customer/auth/forgot", { method: "POST", body: { email } });
      setSent(true);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const back = { href: "/app/sign-in" as const, label: "Back to Sign in", text: "Sign in" };
  return (
    <div className="tela cli">
      <div className="rola">
        {sent ? (
          <>
            <PageHeader
              field="var(--blush)"
              back={back}
              mascot={{ name: "corre", width: 141, height: 116, color: "var(--berry-print)", motion: "corre" }}
              title="Check your email"
            />
            <div style={{ display: "flex", flexDirection: "column", gap: "20px" }} role="status">
              <p className="p">If that email has an account, the link is on its way. It works once, for 30 minutes.</p>
              <p className="sm mu">Nothing yet? Look in spam, or send it again in a minute.</p>
              <div className="cheio">
                <button type="button" className="brm-btn brm-btn-ghost brm-btn-md" onClick={() => setSent(false)}>
                  Use another email
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            <PageHeader
              field="var(--peach)"
              back={back}
              mascot={{ name: "walk", width: 131, height: 116, color: "var(--berry-print)" }}
              title="Forgot it?"
              line="Tell us your email and we’ll send a link to set a new password."
            />
            <form onSubmit={send} noValidate style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
              <Field
                label="Email"
                type="email"
                placeholder="you@email.com"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={error}
              />
              <div className="cheio">
                <button type="submit" className="brm-btn brm-btn-primary brm-btn-md" disabled={busy} aria-busy={busy}>
                  Send the link
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
