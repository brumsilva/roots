"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useState } from "react";
import { Mark } from "@/components/brand/mark";
import { CLAIM_KEY } from "@/components/onboarding/join-flow";
import { Chip } from "@/components/ui/bramble";
import { Field } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api-client";
import { GENDER_OPTIONS } from "@/lib/gender";
import type { CustomerProfile, Gender } from "@/lib/types";
import { WebHeader } from "./web-header";

type Errors = Partial<Record<"first" | "last" | "email" | "phone" | "password" | "form", string>>;
const looksLikePhone = (value: string) => /^(\+[1-9]\d{7,14}|0\d{8,10})$/.test(value.replace(/[\s()-]/g, ""));

/** design-handoff/source/WebJoin: create an account or sign in, as tabs (`/join?mode=signin&next=`). */
export function WebJoin({ initialMode, next }: { initialMode: "join" | "signin"; next: string | null }) {
  const [mode, setMode] = useState(initialMode);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [gender, setGender] = useState<Gender | "">("");
  const [marketing, setMarketing] = useState(false);
  const [location, setLocation] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [claim, setClaim] = useState<string | null>(null);
  const joining = mode === "join";

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading localStorage after hydration
    setClaim(localStorage.getItem(CLAIM_KEY));
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found: Errors = {};
    if (joining && !first.trim()) found.first = "Add your first name.";
    if (joining && !last.trim()) found.last = "Add your last name.";
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) found.email = "Enter a valid email.";
    if (joining && !looksLikePhone(phone))
      found.phone = "Enter a valid number. Irish (08…) and international (+353…) both work.";
    if (joining && password.length < 8) found.password = "Use at least 8 characters.";
    if (!joining && !password) found.password = "Enter your password.";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      let code: string;
      if (joining) {
        const result = await api<{ code: string }>("/api/customer/auth/register", {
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
            ...(claim ? { claimMemberCode: claim } : {}),
          },
        });
        localStorage.removeItem(CLAIM_KEY);
        code = result.code;
      } else {
        await api("/api/customer/auth/login", { method: "POST", body: { email, password } });
        code = (await api<CustomerProfile>("/api/customer/me")).member.member_code;
      }
      // A full load, so the server sees the new session cookie.
      window.location.assign(next ?? `/card/${encodeURIComponent(code)}`);
    } catch (caught) {
      setBusy(false);
      if (!(caught instanceof ApiError)) return setErrors({ form: "Something went wrong. Try again." });
      if (caught.code === "CARD_CLAIM_FAILED") {
        localStorage.removeItem(CLAIM_KEY);
        setClaim(null);
        return setErrors({ form: "We could not move your old card. Ask the team at the counter." });
      }
      const field = { firstName: "first", lastName: "last", email: "email", phone: "phone", password: "password" }[
        caught.field ?? ""
      ] as keyof Errors | undefined;
      setErrors(field ? { [field]: caught.message } : { form: caught.message });
    }
  };

  return (
    <div className="pag" style={{ alignItems: "stretch" }}>
      <div
        style={{
          flex: "1 1 480px",
          background: "var(--peach)",
          color: "var(--on-accent)",
          padding: "0 48px 48px",
          display: "flex",
          flexDirection: "column",
          gap: "24px",
          overflow: "hidden",
        }}
      >
        <WebHeader />
        <h1 className="dl" style={{ fontSize: "clamp(56px, 8vw, 84px)", lineHeight: "0.95", marginTop: "64px" }}>
          {joining ? "Get your club card" : "Good to have you back"}
        </h1>
        <p className="p" style={{ maxWidth: "420px", fontSize: "18px", lineHeight: "28px" }}>
          Your account protects your card and keeps your stamps yours.
        </p>
        <div className="anda" style={{ marginTop: "auto", lineHeight: "0" }}>
          <span className="bicho danca" style={{ display: "inline-block", maxWidth: "100%" }}>
            <Mark
              name="danca"
              width={413}
              height={420}
              color="var(--berry-print)"
              style={{ maxWidth: "100%", height: "auto", aspectRatio: "413 / 420" }}
            />
          </span>
        </div>
      </div>
      <div style={{ flex: "1 1 520px", display: "grid", placeItems: "center", padding: "48px 24px" }}>
        <form
          onSubmit={submit}
          noValidate
          style={{ width: "100%", maxWidth: "480px", display: "flex", flexDirection: "column", gap: "16px" }}
        >
          <div className="ch" role="group" aria-label="Sign in or create account">
            <Chip tone="neutral" selected={joining} onToggle={() => setMode("join")}>
              Create account
            </Chip>
            <Chip tone="neutral" selected={!joining} onToggle={() => setMode("signin")}>
              Sign in
            </Chip>
          </div>
          {joining && claim ? (
            <p className="aviso sm">
              <b>We found a card on this device.</b> Its stamps move to your account when you sign up.
            </p>
          ) : null}
          {errors.form ? (
            <p className="aviso sm" role="alert">
              {errors.form}
            </p>
          ) : null}
          {joining ? (
            <div className="g2">
              <Field
                label="First name"
                autoComplete="given-name"
                value={first}
                onChange={(e) => setFirst(e.target.value)}
                error={errors.first}
              />
              <Field
                label="Last name"
                autoComplete="family-name"
                value={last}
                onChange={(e) => setLast(e.target.value)}
                error={errors.last}
              />
            </div>
          ) : null}
          <Field
            label="Email"
            type="email"
            placeholder="you@email.com"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
          />
          {joining ? (
            <Field
              label="Mobile"
              type="tel"
              placeholder="08… or +353…"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={errors.phone}
            />
          ) : null}
          <Field
            label="Password"
            type="password"
            placeholder={joining ? "At least 8 characters" : "Your password"}
            autoComplete={joining ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          {joining ? (
            <>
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
              <label style={{ display: "flex", gap: "12px" }}>
                <input
                  className="ck"
                  type="checkbox"
                  checked={marketing}
                  onChange={(e) => setMarketing(e.target.checked)}
                />
                <span className="sm">Send me news and offers. Optional.</span>
              </label>
              <label style={{ display: "flex", gap: "12px" }}>
                <input
                  className="ck"
                  type="checkbox"
                  checked={location}
                  onChange={(e) => setLocation(e.target.checked)}
                />
                <span className="sm">
                  Remind me about my card near the shop. Optional. Roots never sees your location.
                </span>
              </label>
            </>
          ) : null}
          <button
            type="submit"
            className="brm-btn brm-btn-primary brm-btn-md"
            style={{ width: "100%" }}
            disabled={busy}
            aria-busy={busy}
          >
            {joining ? "Create my card" : "Sign in"}
          </button>
          {!joining ? (
            <Link
              href="/app/forgot"
              className="brm-btn brm-btn-ghost brm-btn-md lk"
              style={{ alignSelf: "flex-start" }}
            >
              Forgot password?
            </Link>
          ) : null}
        </form>
      </div>
    </div>
  );
}
