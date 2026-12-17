"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useState } from "react";
import { Field } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api-client";
import { GENDER_OPTIONS } from "@/lib/gender";
import type { Gender, Member } from "@/lib/types";
import { AuthShell } from "./auth-shell";

/** A card opened on this device before signing up (/card/[code]); its stamps move to the account. */
export const CLAIM_KEY = "roots:card-code";
const PHONE_HELP = "Enter a valid number. Irish (08…) and international (+353…) both work.";
const looksLikePhone = (value: string) => /^(\+[1-9]\d{7,14}|0\d{8,10})$/.test(value.replace(/[\s()-]/g, ""));
const looksLikeEmail = (value: string) => /^\S+@\S+\.\S+$/.test(value.trim());

type Errors = Partial<Record<"first" | "last" | "email" | "phone" | "password", string>>;

/** design-handoff/source/BoasVindas with StClaim, StTaken, StPhone and StClaimFail. API-C1. */
export function JoinFlow() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [marketing, setMarketing] = useState(false);
  const [location, setLocation] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [claim, setClaim] = useState<{ code: string; stamps: number | null } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const code = localStorage.getItem(CLAIM_KEY);
    if (!code) return;
    api<Member>(`/api/members/${encodeURIComponent(code)}`)
      .then((member) => setClaim({ code, stamps: member.programs.reduce((sum, p) => sum + Math.max(0, p.balance), 0) }))
      // Without an account the count can't be read (API-C12 needs the owner), so it may stay unknown.
      .catch(() => setClaim({ code, stamps: null }));
  }, []);

  const next = (event: FormEvent) => {
    event.preventDefault();
    const found: Errors = {};
    if (!first.trim()) found.first = "Add your first name.";
    if (!last.trim()) found.last = "Add your last name.";
    if (!looksLikeEmail(email)) found.email = "Enter a valid email.";
    setErrors(found);
    if (Object.keys(found).length === 0) setStep(2);
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const found: Errors = {};
    if (!looksLikePhone(phone)) found.phone = PHONE_HELP;
    if (password.length < 8) found.password = "Use at least 8 characters.";
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      await api("/api/customer/auth/register", {
        method: "POST",
        body: {
          firstName: first,
          lastName: last,
          email,
          phone,
          password,
          gender: gender || null,
          marketingOptIn: marketing,
          locationOptIn: location,
          ...(claim ? { claimMemberCode: claim.code } : {}),
        },
      });
      localStorage.removeItem(CLAIM_KEY);
      router.replace("/app/welcome");
    } catch (caught) {
      setBusy(false);
      if (!(caught instanceof ApiError)) return setProblem("Something went wrong. Try again.");
      if (caught.code === "EMAIL_TAKEN" || caught.code === "PHONE_TAKEN") {
        setProblem("That email or mobile already has an account. Try signing in.");
      } else if (caught.code === "CARD_CLAIM_FAILED") {
        localStorage.removeItem(CLAIM_KEY);
        setClaim(null);
        setProblem("We could not move your old card. Ask the team at the counter.");
      } else if (caught.field === "phone") {
        setErrors({ phone: caught.message });
      } else if (caught.field === "password") {
        setErrors({ password: caught.message });
      } else if (caught.field && ["firstName", "lastName", "email"].includes(caught.field)) {
        setStep(1);
        setErrors({
          [caught.field === "firstName" ? "first" : caught.field === "lastName" ? "last" : "email"]: caught.message,
        });
      } else {
        setProblem(caught.message);
      }
    }
  };

  const choices = (
    <>
      <label style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
        <input className="ck" type="checkbox" checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />
        <span className="sm">Send me news and offers. Optional.</span>
      </label>
      <label style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
        <input className="ck" type="checkbox" checked={location} onChange={(e) => setLocation(e.target.checked)} />
        <span className="sm">Remind me about my card near the shop. Optional. Roots never sees your location.</span>
      </label>
    </>
  );

  if (step === 1) {
    return (
      <AuthShell big tagline="A break that grows on you">
        <form onSubmit={next} noValidate style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          <div>
            <h1 className="tt">Get your club card</h1>
            <p className="sm mu">Ten coffees and the next one is on us.</p>
          </div>
          {claim ? (
            <p className="aviso sm">
              <b>We found a card on this phone.</b>{" "}
              {claim.stamps === null
                ? "Its stamps move"
                : claim.stamps === 1
                  ? "Its stamp moves"
                  : `Its ${claim.stamps} stamps move`}{" "}
              to your account when you sign up.
            </p>
          ) : null}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
            <Field
              label="First name"
              placeholder="Marina"
              autoComplete="given-name"
              value={first}
              onChange={(e) => setFirst(e.target.value)}
              error={errors.first}
            />
            <Field
              label="Last name"
              placeholder="Souza"
              autoComplete="family-name"
              value={last}
              onChange={(e) => setLast(e.target.value)}
              error={errors.last}
            />
          </div>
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
          <div className="cheio">
            <button type="submit" className="brm-btn brm-btn-primary brm-btn-md">
              Continue
            </button>
          </div>
          <Link className="brm-btn brm-btn-ghost brm-btn-md lk" href="/app/sign-in">
            I already have a card
          </Link>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <form onSubmit={create} noValidate style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        <h1 className="tt">Two more things</h1>
        {problem ? (
          <p className="aviso sm" role="alert">
            {problem}
          </p>
        ) : null}
        <Field
          label="Mobile"
          type="tel"
          placeholder="08… or +353…"
          autoComplete="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          error={errors.phone}
        />
        <Field
          label="Password"
          type="password"
          placeholder="At least 8 characters"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
        />
        <label className="campo">
          Gender, optional
          <select className="inp" value={gender} onChange={(e) => setGender(e.target.value as Gender | "")}>
            {GENDER_OPTIONS.map((option) => (
              <option key={option.label} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {choices}
        <div className="cheio">
          <button type="submit" className="brm-btn brm-btn-primary brm-btn-md" disabled={busy} aria-busy={busy}>
            Create my card
          </button>
        </div>
        <div className="cheio">
          <button type="button" className="brm-btn brm-btn-ghost brm-btn-md" onClick={() => setStep(1)}>
            Back
          </button>
        </div>
      </form>
    </AuthShell>
  );
}
