"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/brand/icons";
import { Wordmark } from "@/components/brand/mark";
import { ApiError, api } from "@/lib/api-client";
import type { CustomerProfile } from "@/lib/types";
import { useCustomer } from "./customer-context";
import { NavCliente } from "./nav-cliente";
import { PageHeader } from "./page-header";
import { profileBody } from "./profile-body";

type Choice = "cardPushOptIn" | "marketingOptIn" | "locationOptIn";

const CHOICES: { key: Choice; title: string; line: string }[] = [
  { key: "cardPushOptIn", title: "My card", line: "New stamps and rewards" },
  { key: "marketingOptIn", title: "News and offers", line: "Two a week at most" },
  { key: "locationOptIn", title: "Reminder near the shop", line: "Through your wallet card" },
];

function current(profile: CustomerProfile, key: Choice): boolean {
  if (key === "cardPushOptIn") return profile.member.card_push_opt_in ?? true;
  if (key === "marketingOptIn") return profile.member.marketing_opt_in;
  return profile.member.location_opt_in;
}

/** design-handoff/source/Perfil: choices and account. Switches flip at once and flip back if saving fails. */
export function YouScreen() {
  const { profile, setProfile, signOut } = useCustomer();
  const [pending, setPending] = useState<Partial<Record<Choice, boolean>>>({});
  const [error, setError] = useState<string | null>(null);

  const toggle = async (key: Choice) => {
    const next = !(pending[key] ?? current(profile, key));
    setPending((state) => ({ ...state, [key]: next }));
    setError(null);
    try {
      const updated = await api<CustomerProfile>("/api/customer/me", {
        method: "PATCH",
        body: profileBody(profile, { ...pending, [key]: next }),
      });
      setProfile(updated);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "We couldn’t save that. Try again.");
    } finally {
      setPending((state) => {
        const rest = { ...state };
        delete rest[key];
        return rest;
      });
    }
  };

  return (
    <div className="tela cli">
      <div className="rola">
        <PageHeader
          field="var(--berry-print)"
          tone="escuro"
          label={<Wordmark style={{ paddingTop: "2px" }} />}
          mascot={{ name: "danca", width: 114, height: 116, color: "var(--peach)" }}
          title={`${profile.first_name} ${profile.last_name}`.trim()}
          line={profile.email}
        />
        <section>
          <h2 className="tt">Notifications</h2>
          {CHOICES.map((choice) => (
            <label key={choice.key} className="li">
              <span style={{ flex: "1" }}>
                <span className="st" style={{ display: "block" }}>
                  {choice.title}
                </span>
                <span className="sm mu" style={{ display: "block" }}>
                  {choice.line}
                </span>
              </span>
              <input
                className="sw"
                type="checkbox"
                role="switch"
                checked={pending[choice.key] ?? current(profile, choice.key)}
                onChange={() => void toggle(choice.key)}
              />
            </label>
          ))}
          {error ? (
            <p className="err" role="alert" style={{ marginTop: "8px" }}>
              {error}
            </p>
          ) : null}
        </section>
        <section>
          <h2 className="tt">Account</h2>
          <Link className="lin foco" href="/app/you/details">
            <span className="st" style={{ flex: "1" }}>
              Name, contact and password
            </span>
            <Icon name="chevron" size={20} />
          </Link>
          <Link className="lin foco" href="/app/you/data">
            <span className="st" style={{ flex: "1" }}>
              Your data
            </span>
            <Icon name="chevron" size={20} />
          </Link>
        </section>
        <button
          type="button"
          className="brm-btn brm-btn-secondary brm-btn-md"
          style={{ width: "100%" }}
          onClick={() => void signOut()}
        >
          Sign out
        </button>
      </div>
      <NavCliente active="you" />
    </div>
  );
}
