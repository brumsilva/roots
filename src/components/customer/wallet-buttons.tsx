"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api-client";
import type { WalletStatus } from "@/lib/types";

const OFF: WalletStatus = { apple: false, appleHosted: false, google: false };
export const NO_WALLET = "Wallet isn’t set up for this shop yet. This card and its QR already work at the counter.";

/** API-W1. Until it answers, nothing is offered, so a button never leads to a dead end. */
export function useWalletStatus(): WalletStatus | null {
  const [status, setStatus] = useState<WalletStatus | null>(null);
  useEffect(() => {
    let live = true;
    api<WalletStatus>("/api/wallet/status")
      .then((value) => live && setStatus(value))
      .catch(() => live && setStatus(OFF));
    return () => {
      live = false;
    };
  }, []);
  return status;
}

/**
 * Apple and Google Wallet buttons (Cartao, CardReady). The pass carries the same QR,
 * and the queue keeps it in step with the balance (API-W1…W7).
 */
export function WalletButtons({
  memberId,
  layout,
  labels = ["Apple Wallet", "Google Wallet"],
  size = "sm",
}: {
  memberId: string;
  layout: "row" | "stack";
  labels?: [string, string];
  size?: "sm" | "md";
}) {
  const status = useWalletStatus();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!status) return null;
  const apple = status.apple || status.appleHosted;
  if (!apple && !status.google) return <p className="sm">{NO_WALLET}</p>;

  const addGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      const { url } = await api<{ url: string }>("/api/wallet/google", { method: "POST", body: { id: memberId } });
      window.location.assign(url);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  };

  const cls = `brm-btn brm-btn-secondary brm-btn-${size}`;
  const buttons = (
    <>
      {apple ? (
        // A plain link: Safari opens the .pkpass (or PassEntry's page) itself.
        <a
          className={`${cls} lk`}
          href={`/api/wallet/apple/${memberId}`}
          style={{ minHeight: "48px", width: layout === "stack" ? "100%" : undefined }}
        >
          {labels[0]}
        </a>
      ) : null}
      {status.google ? (
        <button
          className={cls}
          type="button"
          onClick={addGoogle}
          disabled={busy}
          aria-busy={busy}
          style={{ minHeight: "48px", width: layout === "stack" ? "100%" : undefined }}
        >
          {labels[1]}
        </button>
      ) : null}
    </>
  );
  return (
    <>
      {layout === "row" ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: apple && status.google ? "repeat(2, minmax(0, 1fr))" : "1fr",
            gap: "12px",
          }}
        >
          {buttons}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>{buttons}</div>
      )}
      {error ? (
        <p className="sm" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
