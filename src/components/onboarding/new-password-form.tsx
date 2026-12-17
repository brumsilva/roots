"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Wordmark } from "@/components/brand/mark";
import { PageHeader } from "@/components/customer/page-header";
import { Field } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api-client";

const logo = <Wordmark style={{ paddingTop: "2px" }} />;

export function ExpiredLink() {
  return (
    <div className="tela cli">
      <div className="rola">
        <PageHeader
          field="var(--terracotta)"
          label={logo}
          mascot={{ name: "zen", width: 143, height: 116, color: "#fcf4e2" }}
          title="Link expired"
        />
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <p className="p">Links work once, for 30 minutes. Ask for a new one and use the latest email.</p>
          <Link href="/app/forgot" className="brm-btn brm-btn-primary brm-btn-md lk" style={{ width: "100%" }}>
            Send a new link
          </Link>
        </div>
      </div>
    </div>
  );
}

/** design-handoff/source/NewPassword with StDone and StExpired. */
export function NewPasswordForm({ token, email }: { token: string; email: string }) {
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<{ password?: string; again?: string; form?: string }>({});
  const [state, setState] = useState<"form" | "done" | "expired">("form");
  const [busy, setBusy] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const short = password.length < 8;
    const differ = password !== again;
    if (short || differ) {
      return setErrors({
        password: short ? "Use at least 8 characters." : undefined,
        again: !short && differ ? "The two passwords don’t match." : undefined,
      });
    }
    setErrors({});
    setBusy(true);
    try {
      await api("/api/customer/auth/reset", { method: "POST", body: { token, password } });
      setState("done");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 410) setState("expired");
      else setErrors({ form: caught instanceof ApiError ? caught.message : "Something went wrong. Try again." });
    } finally {
      setBusy(false);
    }
  };

  if (state === "expired") return <ExpiredLink />;
  if (state === "done") {
    return (
      <div className="tela cli">
        <div className="rola">
          <PageHeader
            field="var(--blush)"
            label={logo}
            height={200}
            mascot={{ name: "danca", width: 196, height: 200, color: "var(--berry-print)" }}
            title="All sorted"
            line="Your new password is saved."
          />
          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <Link href="/app/sign-in" className="brm-btn brm-btn-primary brm-btn-md lk" style={{ width: "100%" }}>
              Sign in
            </Link>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="tela cli">
      <div className="rola">
        <PageHeader
          field="var(--peach)"
          label={logo}
          mascot={{ name: "garcom", width: 142, height: 116, color: "var(--berry-print)" }}
          title="New password"
          line={`For ${email}`}
        />
        <form onSubmit={save} noValidate style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <Field
            label="New password"
            type="password"
            placeholder="At least 8 characters"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
          />
          <Field
            label="Type it again"
            type="password"
            placeholder="Same password"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            error={errors.again}
          />
          {errors.form ? (
            <p className="err" role="alert">
              {errors.form}
            </p>
          ) : null}
          <div className="cheio">
            <button type="submit" className="brm-btn brm-btn-primary brm-btn-md" disabled={busy} aria-busy={busy}>
              Save password
            </button>
          </div>
          <p className="sm mu">You’ll be signed out everywhere else.</p>
        </form>
      </div>
    </div>
  );
}
