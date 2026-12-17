"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Wordmark } from "@/components/brand/mark";
import { PageHeader } from "@/components/customer/page-header";
import { Field } from "@/components/ui/field";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import type { StaffRole } from "@/lib/types";

const logo = <Wordmark style={{ paddingTop: "2px" }} />;

const CAN: Record<StaffRole, string> = {
  barista: "Add stamps, redeem rewards, count stock and tick off tasks. Fixing a balance takes a manager.",
  manager: "Everything a barista does, plus fixing balances, products, offers, notifications and inviting the team.",
  owner: "Everything, including the loyalty rules and the café’s settings.",
};

/** BtInvite: the invite was used, replaced or is older than 7 days. */
export function InviteExpired() {
  return (
    <div className="tela cli">
      <div className="rola">
        <PageHeader
          field="var(--terracotta)"
          label={logo}
          mascot={{ name: "zen", width: 143, height: 116, color: "#fcf4e2" }}
          title="Invite expired"
        />
        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <p className="p">Invites last 7 days. Ask your manager to send a new one.</p>
        </div>
      </div>
    </div>
  );
}

/** InviteAccept. */
export function InviteAccept(props: { token: string; role: StaffRole; inviter: string; location: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ name?: string; password?: string; form?: string }>({});
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);

  const join = async (event: FormEvent) => {
    event.preventDefault();
    const next = {
      name: name.trim() ? undefined : "Add your name.",
      password: password.length >= 8 ? undefined : "Use at least 8 characters.",
    };
    if (next.name || next.password) return setErrors(next);
    setErrors({});
    setBusy(true);
    try {
      await api("/api/auth/invite", { method: "POST", body: { token: props.token, name: name.trim(), password } });
      router.replace(props.role === "barista" ? "/staff/counter" : "/staff");
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 410) setExpired(true);
      else setErrors({ form: caught instanceof ApiError && !caught.retryable ? caught.message : NO_ANSWER });
      setBusy(false);
    }
  };

  if (expired) return <InviteExpired />;
  const article = props.role === "owner" ? "an" : "a";
  return (
    <div className="tela cli">
      <div className="rola">
        <PageHeader
          field="var(--peach)"
          label={logo}
          height={130}
          mascot={{ name: "danca", width: 128, height: 130, color: "var(--berry-print)" }}
          title="Welcome in"
          line={`${props.inviter} added you as ${article} ${props.role} at ${props.location}.`}
        />
        <form onSubmit={join} noValidate style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <Field
            label="Your name"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((all) => ({ ...all, name: undefined }));
            }}
            error={errors.name}
          />
          <Field
            label="Choose a password"
            type="password"
            placeholder="At least 8 characters"
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setErrors((all) => ({ ...all, password: undefined }));
            }}
            error={errors.password}
          />
          <div className="card">
            <h2 className="st">
              As {article} {props.role} you can
            </h2>
            <p className="p mu">{CAN[props.role]}</p>
          </div>
          {errors.form ? (
            <p className="err" role="alert">
              {errors.form}
            </p>
          ) : null}
          <div className="cheio">
            <button type="submit" className="brm-btn brm-btn-primary brm-btn-md" disabled={busy} aria-busy={busy}>
              Join the team
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
