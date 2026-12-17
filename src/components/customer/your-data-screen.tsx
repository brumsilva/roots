"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Field } from "@/components/ui/field";
import { ApiError, api } from "@/lib/api-client";
import { lookFor } from "@/lib/program-look";
import type { ProgramBalance } from "@/lib/types";
import { BALANCES_KEY, useCustomer } from "./customer-context";
import { NavCliente } from "./nav-cliente";
import { PageHeader } from "./page-header";

/** "7 coffee, 2 bowl and 3 sandwich stamps" */
function whatYouLose(programs: ProgramBalance[]): string | null {
  const parts = programs.filter((p) => p.balance > 0).map((p) => `${p.balance} ${lookFor(p).word}`);
  if (parts.length === 0) return null;
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  return `${list} stamps`;
}

function DeleteDialog({ onClose }: { onClose: () => void }) {
  const { profile } = useCustomer();
  const [understood, setUnderstood] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLElement>(null);
  const router = useRouter();
  const lose = whatYouLose(profile.member.programs);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>("input")?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [onClose]);

  const remove = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/customer/me", { method: "DELETE", body: { password, confirm: true } });
      localStorage.removeItem(BALANCES_KEY);
      localStorage.removeItem("roots:profile");
      router.replace("/app/start");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="veu" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <section ref={box} className="dlg" role="dialog" aria-modal="true" aria-labelledby="delete-title">
        <form onSubmit={remove} style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <h2 className="tt" id="delete-title">
            Delete your account?
          </h2>
          <p className="p">
            {lose
              ? `You’ll lose ${lose}. We can’t bring them back.`
              : "Your card stops working. We can’t bring it back."}
          </p>
          <label style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
            <input
              className="ck"
              type="checkbox"
              checked={understood}
              onChange={(e) => setUnderstood(e.target.checked)}
            />
            <span className="p">I understand my stamps will be lost.</span>
          </label>
          {understood ? (
            <Field
              label="Your password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={error}
            />
          ) : null}
          <div className="ch">
            {understood ? (
              <button
                type="submit"
                className="brm-btn brm-btn-secondary brm-btn-md"
                disabled={busy || !password}
                aria-busy={busy}
                style={{ color: "var(--error)", borderColor: "var(--error)" }}
              >
                Delete for good
              </button>
            ) : null}
            <button type="button" className="brm-btn brm-btn-secondary brm-btn-md" onClick={onClose}>
              Keep my card
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

/** design-handoff/source/YourData and StDelete. API-C7 (export) and API-C6 (delete, INV-11). */
export function YourDataScreen({ startDeleting = false }: { startDeleting?: boolean }) {
  const [deleting, setDeleting] = useState(startDeleting);
  return (
    <div className="tela cli">
      <div className="rola">
        <PageHeader
          field="var(--blush)"
          back={{ href: "/app/you", label: "Back to You", text: "You" }}
          mascot={{ name: "zen", width: 114, height: 92, color: "var(--berry-print)" }}
          height={92}
          title="Your data"
        />
        <section
          className="card"
          style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "flex-start" }}
        >
          <h2 className="st">Get a copy</h2>
          <p className="p mu">Your details, cards and full history in one file.</p>
          {/* A plain link: the server sends it as an attachment (Content-Disposition). */}
          <a className="brm-btn brm-btn-secondary brm-btn-md lk" href="/api/customer/data" download>
            Download a copy
          </a>
        </section>
        <section
          className="card"
          style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "flex-start" }}
        >
          <h2 className="st">What we keep</h2>
          <p className="p mu">
            Your name, email and mobile, to protect your card. Your stamps, to run the club. We never see where you are.
          </p>
        </section>
        <section style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "flex-start" }}>
          <h2 className="st">Delete account</h2>
          <p className="p mu">Your card stops working and your stamps are gone for good.</p>
          <div className="perigo">
            <button type="button" className="brm-btn brm-btn-secondary brm-btn-md" onClick={() => setDeleting(true)}>
              Delete my account
            </button>
          </div>
        </section>
      </div>
      <NavCliente active="you" />
      {deleting ? <DeleteDialog onClose={() => setDeleting(false)} /> : null}
    </div>
  );
}
