"use client";

import type { Route } from "next";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Mark } from "@/components/brand/mark";
import { Wave } from "@/components/brand/wave";
import { Field } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api-client";

/** design-handoff/source/StaffSignIn with BtWrong and the "access turned off" state. API-S1. */
export function StaffSignIn({ next }: { next: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) found.email = "Enter your work email.";
    if (!password) found.password = "Enter your password.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setProblem(null);
    try {
      const { role } = await api<{ role: string }>("/api/auth/login", { method: "POST", body: { email, password } });
      // A full load, so the server reads the new session. Baristas start at the counter.
      window.location.assign(next ?? (role === "barista" ? "/staff/counter" : "/staff"));
    } catch (caught) {
      setBusy(false);
      if (caught instanceof ApiError && (caught.status === 403 || caught.status === 429)) setLocked(true);
      setProblem(caught instanceof ApiError ? caught.message : "Something went wrong. Try again.");
    }
  };

  return (
    <div className="tela" style={{ background: "var(--ink)", color: "var(--surface)" }}>
      <div style={{ flex: "1", display: "grid", placeItems: "center", paddingTop: "40px" }}>
        <div
          role="img"
          aria-label="Roots"
          style={{ position: "relative", width: "222px", height: "59px", margin: "21px 0 20px" }}
        >
          <Mark name="wordm" width={222} height={59} color="var(--surface)" />
          <Mark
            name="walk"
            width={111}
            height={98}
            color="var(--peach)"
            style={{ position: "absolute", left: "22px", top: "-20px" }}
          />
        </div>
      </div>
      <form
        onSubmit={submit}
        noValidate
        style={{
          position: "relative",
          flex: "none",
          background: "var(--surface)",
          color: "var(--ink)",
          padding: "12px 20px 28px",
          display: "flex",
          flexDirection: "column",
          gap: "14px",
        }}
      >
        <Wave style={{ top: "-27px", bottom: "auto" }} />
        <div>
          <h1 className="tt">Hi, team</h1>
          <p className="sm mu">Sign in to add stamps and look after the shop.</p>
        </div>
        {problem ? (
          <p className="aviso sm" role="alert">
            {problem}
          </p>
        ) : null}
        <Field
          label="Work email"
          type="email"
          placeholder="you@roots.ie"
          autoComplete="username"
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
          <span className="sm mu" style={{ minHeight: "44px", display: "flex", alignItems: "center" }}>
            Forgot it? Ask a manager.
          </span>
          <Link
            href={"/app/sign-in" as Route}
            className="brm-btn brm-btn-ghost brm-btn-sm lk"
            style={{ minHeight: "44px", marginRight: "-16px" }}
          >
            I’m a customer
          </Link>
        </div>
        <p className="sm mu">Everything you record is saved with your name and the time.</p>
      </form>
    </div>
  );
}
