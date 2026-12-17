"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";

export type SettingsValues = {
  shopName: string;
  address: string;
  opensAt: string;
  closesAt: string;
  rewardCostCents: number | null;
  weekly: number;
  quietFrom: string;
  quietUntil: string;
};

type Fields = {
  shopName: string;
  address: string;
  opensAt: string;
  closesAt: string;
  cost: string;
  weekly: string;
  quietFrom: string;
  quietUntil: string;
};
type Errors = Partial<Record<keyof Fields | "form", string>>;

const toFields = (v: SettingsValues): Fields => ({
  shopName: v.shopName,
  address: v.address,
  opensAt: v.opensAt,
  closesAt: v.closesAt,
  cost: v.rewardCostCents === null ? "" : (v.rewardCostCents / 100).toFixed(2),
  weekly: String(v.weekly),
  quietFrom: v.quietFrom,
  quietUntil: v.quietUntil,
});

function Field(props: {
  label: string;
  type?: string;
  value: string;
  error?: string;
  inputMode?: "decimal" | "numeric";
  onChange: (value: string) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}>
      <label className="campo">
        {props.label}
        <input
          className="inp"
          type={props.type ?? "text"}
          autoComplete="off"
          inputMode={props.inputMode}
          value={props.value}
          aria-invalid={props.error ? true : undefined}
          onChange={(e) => props.onChange(e.target.value)}
        />
      </label>
      {props.error ? (
        <p className="err" role="alert">
          {props.error}
        </p>
      ) : null}
    </div>
  );
}

/** PainelAjustes: the two columns of fields, with the server-rendered lists slotted in. */
export function SettingsForm({
  initial,
  locations,
  connections,
}: {
  initial: SettingsValues;
  locations: ReactNode;
  connections: ReactNode;
}) {
  const router = useRouter();
  const [f, setF] = useState<Fields>(toFields(initial));
  const [errors, setErrors] = useState<Errors>({});
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof Fields) => (value: string) => {
    setF((all) => ({ ...all, [key]: value }));
    setErrors((all) => ({ ...all, [key]: undefined, form: undefined }));
    setSaved(false);
  };

  const save = async () => {
    const next: Errors = {};
    if (!f.shopName.trim()) next.shopName = "Add the shop name.";
    if (f.closesAt <= f.opensAt) next.closesAt = "Closing must be after opening.";
    const cost = f.cost.trim().replace(",", ".");
    if (cost && !/^\d{1,3}(\.\d{1,2})?$/.test(cost)) next.cost = "Enter an amount, like 0.90.";
    if (!/^[0-7]$/.test(f.weekly.trim())) next.weekly = "Use a number from 0 to 7.";
    if (Object.keys(next).length) return setErrors(next);
    setBusy(true);
    try {
      await api("/api/staff/settings", {
        method: "PATCH",
        body: {
          shopName: f.shopName,
          address: f.address,
          opensAt: f.opensAt,
          closesAt: f.closesAt,
          rewardCostCents: cost ? Math.round(Number(cost) * 100) : null,
          weekly: Number(f.weekly),
          quietFrom: f.quietFrom,
          quietUntil: f.quietUntil,
        },
      });
      setSaved(true);
      router.refresh();
    } catch (caught) {
      if (caught instanceof ApiError && caught.field && caught.field in f) {
        setErrors({ [caught.field]: caught.message });
      } else {
        setErrors({ form: caught instanceof ApiError && !caught.retryable ? caught.message : NO_ANSWER });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="duo">
      <div style={{ flex: "1 1 440px", minWidth: "0", display: "flex", flexDirection: "column", gap: "28px" }}>
        <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
          <h2 className="tt">Shop</h2>
          <div className="g2">
            <Field label="Name" value={f.shopName} error={errors.shopName} onChange={set("shopName")} />
            <Field label="Address" value={f.address} error={errors.address} onChange={set("address")} />
            <Field label="Opens" type="time" value={f.opensAt} error={errors.opensAt} onChange={set("opensAt")} />
            <Field label="Closes" type="time" value={f.closesAt} error={errors.closesAt} onChange={set("closesAt")} />
          </div>
        </section>
        {locations}
        <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
          <h2 className="tt">Rewards cost</h2>
          <div style={{ maxWidth: "240px" }}>
            <Field
              label="One regular coffee costs you"
              inputMode="decimal"
              value={f.cost}
              error={errors.cost}
              onChange={set("cost")}
            />
          </div>
          <p className="sm mu">Used for the cost on Overview. Leave it empty and we won’t guess.</p>
        </section>
      </div>
      <div style={{ flex: "1 1 400px", minWidth: "0", display: "flex", flexDirection: "column", gap: "28px" }}>
        {connections}
        <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
          <h2 className="tt">Message limits</h2>
          <div className="g2">
            <Field
              label="Most a person gets in a week"
              type="number"
              inputMode="numeric"
              value={f.weekly}
              error={errors.weekly}
              onChange={set("weekly")}
            />
            <div />
            <Field
              label="Quiet from"
              type="time"
              value={f.quietFrom}
              error={errors.quietFrom}
              onChange={set("quietFrom")}
            />
            <Field
              label="Quiet until"
              type="time"
              value={f.quietUntil}
              error={errors.quietUntil}
              onChange={set("quietUntil")}
            />
          </div>
        </section>
        <div className="ch">
          <Button variant="primary" size="md" onClick={() => void save()} disabled={busy} aria-busy={busy}>
            {saved ? "Saved" : "Save settings"}
          </Button>
          {errors.form ? (
            <p className="err" role="alert">
              {errors.form}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}
