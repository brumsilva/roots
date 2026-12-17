"use client";

import type { Route } from "next";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Field } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api-client";
import { AuthShell, SocialButtons } from "./auth-shell";

/** design-handoff/source/SignIn with StWrong and StLocked. API-C2. */
export function SignInForm({ next, social }: { next: string; social: { apple: boolean; google: boolean } }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) found.email = "Enter a valid email.";
    if (!password) found.password = "Enter your password.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setProblem(null);
    try {
      await api("/api/customer/auth/login", { method: "POST", body: { email, password } });
      // A full load, so the signed-in layout reads the new session cookie.
      window.location.assign(next);
    } catch (caught) {
      setBusy(false);
      if (caught instanceof ApiError && caught.status === 429) {
        setLocked(true);
        setProblem(caught.message);
      } else {
        setProblem(caught instanceof ApiError ? caught.message : "Something went wrong. Try again.");
      }
    }
  };

  const anySocial = social.apple || social.google;
  return (
    <AuthShell>
      <form onSubmit={submit} noValidate style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <div>
          <h1 className="tt">Good to have you back</h1>
          <p className="sm mu">Your stamps are right where you left them.</p>
        </div>
        {problem ? (
          <p className="aviso sm" role="alert">
            {problem}
          </p>
        ) : null}
        {anySocial ? (
          <>
            <SocialButtons {...social} />
            <p className="sm mu" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span style={{ flex: "1", height: "2px", background: "var(--line)" }} />
              or with email
              <span style={{ flex: "1", height: "2px", background: "var(--line)" }} />
            </p>
          </>
        ) : null}
        <Field
          label="Email"
          type="email"
          placeholder="you@email.com"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <Field
          label="Password"
          type="password"
          placeholder="Your password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <Link
          href="/app/forgot"
          className="brm-btn brm-btn-ghost brm-btn-sm lk"
          style={{ minHeight: "44px", alignSelf: "flex-start", marginLeft: "-16px" }}
        >
          Forgot password?
        </Link>
        <div className="cheio">
          <button
            type="submit"
            className="brm-btn brm-btn-primary brm-btn-md"
            disabled={busy || locked}
            aria-busy={busy}
          >
            Sign in
          </button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <Link
            href="/app/start"
            className="brm-btn brm-btn-ghost brm-btn-sm lk"
            style={{ minHeight: "44px", marginLeft: "-16px" }}
          >
            Create account
          </Link>
          <Link
            href={"/staff/login" as Route}
            className="brm-btn brm-btn-ghost brm-btn-sm lk"
            style={{ minHeight: "44px", marginRight: "-16px" }}
          >
            I work here
          </Link>
        </div>
      </form>
    </AuthShell>
  );
}
