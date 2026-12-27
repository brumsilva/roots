"use client";

import type { Route } from "next";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Mark } from "@/components/brand/mark";
import { Wave } from "@/components/brand/wave";
import { Field } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api-client";

/**
 * Team sign in. On a phone it is design-handoff/source/StaffSignIn (with BtWrong and the "access
 * turned off" state); in a wide browser it is PainelEntrar, two columns. One form, so typing
 * survives a window resize; `globals.css` (.entrar) swaps the layout. API-S1.
 */
export function StaffSignIn({ next }: { next: string | null }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);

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
    <div className="tela entrar">
      {/* PainelEntrar: the ROOTS letters with the mascot walking over them. */}
      <div className="entrar-arte" aria-hidden="true">
        <div className="entrar-palco">
          <Mark
            name="lr"
            width={269}
            height={330}
            color="var(--peach)"
            style={{ position: "absolute", left: "70px", top: "90px", transform: "rotate(-3deg)" }}
          />
          <Mark
            name="lo"
            width={208}
            height={280}
            color="#fcf4e2"
            style={{ position: "absolute", left: "50px", top: "450px", transform: "rotate(-4deg)" }}
          />
          <Mark
            name="lt"
            width={222}
            height={280}
            color="var(--ink)"
            style={{ position: "absolute", left: "246px", top: "462px", transform: "rotate(2deg)" }}
          />
          <Mark
            name="ls"
            width={216}
            height={280}
            color="#fcf4e2"
            style={{ position: "absolute", left: "448px", top: "446px", transform: "rotate(4deg)" }}
          />
          <div className="anda" style={{ position: "absolute", left: "190px", top: "70px" }}>
            <span className="bicho">
              <Mark name="walk" width={447} height={396} color="var(--berry-print)" />
            </span>
          </div>
        </div>
      </div>

      {/* StaffSignIn: the wordmark on ink. */}
      <div className="entrar-topo">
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

      <main className="entrar-lado">
        <form onSubmit={submit} noValidate className="entrar-form">
          <Wave style={{ top: "-27px", bottom: "auto" }} />
          <div>
            <h1 className="tt so-tel">Hi, team</h1>
            <h1 className="dm so-pc">Hi, team</h1>
            <p className="sm mu so-tel">Sign in to add stamps and look after the shop.</p>
            <p className="p mu so-pc" style={{ marginTop: "8px" }}>
              Sign in to run the club.
            </p>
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

          <div className="so-tel">
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <button
                type="button"
                className="brm-btn brm-btn-ghost brm-btn-sm"
                style={{ minHeight: "44px", marginLeft: "-16px" }}
                aria-expanded={forgot}
                aria-controls="entrar-forgot-phone"
                onClick={() => setForgot((open) => !open)}
              >
                Forgot password?
              </button>
              <Link
                href={"/app/sign-in" as Route}
                className="brm-btn brm-btn-ghost brm-btn-sm lk"
                style={{ minHeight: "44px", marginRight: "-16px" }}
              >
                I’m a customer
              </Link>
            </div>
          </div>
          {forgot ? (
            <p id="entrar-forgot-phone" className="aviso sm so-tel" role="status">
              Ask a manager to send you a new invite. It sets a new password.
            </p>
          ) : null}
          <p className="sm mu so-tel">Everything you record is saved with your name and the time.</p>

          {/* The team has no email reset (H8): a manager sends a new invite. */}
          <div className="so-pc">
            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
              <button
                type="button"
                className="brm-btn brm-btn-ghost brm-btn-md"
                aria-expanded={forgot}
                aria-controls="entrar-forgot"
                onClick={() => setForgot((open) => !open)}
              >
                Forgot password?
              </button>
              {forgot ? (
                <p id="entrar-forgot" className="aviso sm" role="status">
                  Ask a manager to send you a new invite. It sets a new password.
                </p>
              ) : null}
              <p className="sm mu">This is private. Ask your manager if you need access.</p>
            </div>
          </div>
        </form>
      </main>
    </div>
  );
}
