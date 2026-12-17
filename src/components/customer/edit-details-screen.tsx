"use client";

import { type FormEvent, useState } from "react";
import { Field } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api-client";
import { GENDER_OPTIONS } from "@/lib/gender";
import type { CustomerProfile, Gender } from "@/lib/types";
import { useCustomer } from "./customer-context";
import { NavCliente } from "./nav-cliente";
import { PageHeader } from "./page-header";
import { profileBody } from "./profile-body";

type Errors = Partial<Record<"firstName" | "lastName" | "phone" | "form", string>>;

/** design-handoff/source/EditDetails. The email is the sign-in, so it can't change here (API-C5). */
export function EditDetailsScreen() {
  const { profile, setProfile } = useCustomer();
  const [first, setFirst] = useState(profile.first_name);
  const [last, setLast] = useState(profile.last_name);
  const [phone, setPhone] = useState(profile.phone);
  const [gender, setGender] = useState<Gender | "">(profile.gender ?? "");
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [linkSent, setLinkSent] = useState(false);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const found: Errors = {};
    if (!first.trim()) found.firstName = "Add a name.";
    if (!last.trim()) found.lastName = "Add a surname.";
    if (!phone.trim()) found.phone = "Add a mobile number.";
    setErrors(found);
    setSaved(false);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      const updated = await api<CustomerProfile>("/api/customer/me", {
        method: "PATCH",
        body: profileBody(profile, { firstName: first, lastName: last, phone, gender: gender || null }),
      });
      setProfile(updated);
      setPhone(updated.phone);
      setSaved(true);
    } catch (caught) {
      if (caught instanceof ApiError && caught.field && ["firstName", "lastName", "phone"].includes(caught.field)) {
        setErrors({ [caught.field]: caught.message });
      } else {
        setErrors({ form: caught instanceof ApiError ? caught.message : "We couldn’t save that. Try again." });
      }
    } finally {
      setSaving(false);
    }
  };

  const sendLink = async () => {
    // Always "sent": the answer never says whether an email has an account (SEC, 06-decisoes).
    await api("/api/customer/auth/forgot", { method: "POST", body: { email: profile.email } }).catch(() => undefined);
    setLinkSent(true);
  };

  return (
    <div className="tela cli">
      <form className="rola" style={{ gap: "16px" }} onSubmit={save} noValidate>
        <PageHeader
          field="var(--peach)"
          back={{ href: "/app/you", label: "Back to You", text: "You" }}
          mascot={{ name: "walk", width: 104, height: 92, color: "var(--berry-print)" }}
          height={92}
          title="Your details"
        />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px" }}>
          <Field
            label="First name"
            autoComplete="given-name"
            value={first}
            onChange={(e) => setFirst(e.target.value)}
            error={errors.firstName}
          />
          <Field
            label="Last name"
            autoComplete="family-name"
            value={last}
            onChange={(e) => setLast(e.target.value)}
            error={errors.lastName}
          />
        </div>
        <Field label="Email" type="email" value={profile.email} readOnly aria-readonly="true" />
        <Field
          label="Mobile"
          type="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          error={errors.phone}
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
        <div className="cheio">
          <button type="submit" className="brm-btn brm-btn-primary brm-btn-md" disabled={saving} aria-busy={saving}>
            {saved ? "Saved" : "Save changes"}
          </button>
        </div>
        {errors.form ? (
          <p className="err" role="alert">
            {errors.form}
          </p>
        ) : null}
        <p className="sm mu" role="status">
          {saved ? "Your details are saved." : "To change your email, ask the team at the counter."}
        </p>
        <div
          style={{
            borderTop: "2px solid var(--line)",
            paddingTop: "16px",
            display: "flex",
            flexDirection: "column",
            gap: "10px",
            alignItems: "flex-start",
          }}
        >
          <h2 className="st">Password</h2>
          <button
            type="button"
            className="brm-btn brm-btn-secondary brm-btn-md"
            onClick={() => void sendLink()}
            disabled={linkSent}
          >
            {linkSent ? "Link sent to your email" : "Email me a password link"}
          </button>
        </div>
      </form>
      <NavCliente active="you" />
    </div>
  );
}
