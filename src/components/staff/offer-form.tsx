"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import { WEEKDAYS } from "@/lib/offers";
import type { OfferKind, Program } from "@/lib/types";

const KINDS: { key: OfferKind; label: string; hint: string }[] = [
  { key: "stamps", label: "Extra stamps", hint: "The counter adds the extra stamps by itself." },
  { key: "price", label: "Set price", hint: "The price still has to be set on the till." },
  { key: "extra", label: "Free extra", hint: "The counter reminds the team to add it." },
  { key: "message", label: "Just a message", hint: "No stamps or prices change." },
];
const CARD_LABEL: Record<string, string> = { coffee: "Coffee", bowl: "Açaí bowls", sandwich: "Sandwiches" };
const LIMITS: { value: number | null; label: string }[] = [
  { value: null, label: "No limit" },
  { value: 1, label: "1 a day" },
  { value: 2, label: "2 a day" },
];

type Errors = Partial<Record<"title" | "message" | "start" | "end" | "programs", string>>;

/** design-handoff/source/PainelPromocao. Runs from today until someone pauses it. */
export function OfferForm({ programs, opensAt, closesAt }: { programs: Program[]; opensAt: string; closesAt: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<OfferKind>("stamps");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [cards, setCards] = useState<string[]>([]);
  const [days, setDays] = useState<number[]>([]);
  const [start, setStart] = useState(opensAt);
  const [end, setEnd] = useState(closesAt);
  const [limit, setLimit] = useState<number | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [failure, setFailure] = useState<string | null>(null);

  const toggle = <T,>(list: T[], value: T) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  const dayNames = [...days].sort().map((d) => WEEKDAYS[d - 1]);
  const summary = `${dayNames.length ? dayNames.join(", ") : "No days yet"}, ${start} to ${end}`;

  const save = async () => {
    const next: Errors = {};
    if (title.trim().length < 2) next.title = "Add a title.";
    if (message.trim().length < 2) next.message = "Add a short message.";
    if (end <= start) next.end = "The end must be after the start.";
    if (!days.length) next.start = "Pick at least one day.";
    if (kind === "stamps" && !cards.length) next.programs = "Pick at least one card.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setState("saving");
    setFailure(null);
    try {
      await api("/api/staff/promotions", {
        body: {
          title: title.trim(),
          message: message.trim(),
          active: true,
          kind,
          programs: cards,
          days: [...days].sort(),
          startTime: start,
          endTime: end,
          dailyLimit: limit,
        },
      });
      setState("saved");
      router.push("/staff/offers" as Route);
      router.refresh();
    } catch (error) {
      setFailure(error instanceof ApiError && !error.retryable ? error.message : NO_ANSWER);
      setState("idle");
    }
  };

  const clear = (key: keyof Errors) => setErrors((all) => ({ ...all, [key]: undefined }));
  const field = (
    key: "title" | "message",
    label: string,
    value: string,
    set: (v: string) => void,
    placeholder?: string,
  ) => (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}>
      <label className="campo">
        {label}
        <input
          className="inp"
          type="text"
          placeholder={placeholder}
          autoComplete="off"
          value={value}
          aria-invalid={errors[key] ? true : undefined}
          onChange={(e) => {
            set(e.target.value);
            clear(key);
            setState("idle");
          }}
        />
      </label>
      {errors[key] ? (
        <p className="err" role="alert">
          {errors[key]}
        </p>
      ) : null}
    </div>
  );

  return (
    <div className="duo">
      <div style={{ flex: "3 1 440px", minWidth: "0", display: "flex", flexDirection: "column", gap: "22px" }}>
        <div className="campo">
          <span>What kind</span>
          <div className="ch">
            {KINDS.map((k) => (
              <Chip key={k.key} tone="neutral" selected={kind === k.key} onToggle={() => setKind(k.key)}>
                {k.label}
              </Chip>
            ))}
          </div>
        </div>
        {field("title", "Title", title, setTitle, "e.g. Double sandwich stamps")}
        {field("message", "What customers read", message, setMessage, "e.g. Every sandwich counts twice at lunch.")}
        <div className="campo">
          <span>For which card</span>
          <div className="ch">
            {programs.map((program) => (
              <Chip
                key={program.id}
                tone="peach"
                selected={cards.includes(program.id)}
                onToggle={() => {
                  setCards((c) => toggle(c, program.id));
                  clear("programs");
                }}
              >
                {CARD_LABEL[program.id] ?? program.name}
              </Chip>
            ))}
          </div>
          {errors.programs ? (
            <p className="err" role="alert">
              {errors.programs}
            </p>
          ) : null}
        </div>
        <div className="campo">
          <span>Days</span>
          <div className="ch">
            {WEEKDAYS.map((day, i) => (
              <Chip
                key={day}
                tone="peach"
                selected={days.includes(i + 1)}
                onToggle={() => {
                  setDays((d) => toggle(d, i + 1));
                  clear("start");
                }}
              >
                {day}
              </Chip>
            ))}
          </div>
        </div>
        <div className="g2">
          <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}>
            <label className="campo">
              Starts
              <input className="inp" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            {errors.start ? (
              <p className="err" role="alert">
                {errors.start}
              </p>
            ) : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}>
            <label className="campo">
              Ends
              <input
                className="inp"
                type="time"
                value={end}
                onChange={(e) => {
                  setEnd(e.target.value);
                  clear("end");
                }}
              />
            </label>
            {errors.end ? (
              <p className="err" role="alert">
                {errors.end}
              </p>
            ) : null}
          </div>
        </div>
        <div className="campo">
          <span>Limit for each person</span>
          <div className="ch">
            {LIMITS.map((option) => (
              <Chip
                key={option.label}
                tone="neutral"
                selected={limit === option.value}
                onToggle={() => setLimit(option.value)}
              >
                {option.label}
              </Chip>
            ))}
          </div>
        </div>
        {failure ? (
          <p className="aviso sm" role="alert">
            {failure}
          </p>
        ) : null}
        <div className="ch">
          <Button variant="primary" size="md" onClick={() => void save()} disabled={state === "saving"}>
            {state === "saved" ? "Offer saved" : state === "saving" ? "Saving…" : "Save offer"}
          </Button>
          <Link href={"/staff/offers" as Route} className="brm-btn brm-btn-ghost brm-btn-md lk">
            Cancel
          </Link>
        </div>
      </div>
      <div style={{ flex: "2 1 320px", minWidth: "0", display: "flex", flexDirection: "column", gap: "14px" }}>
        <h2 className="tt">In the app</h2>
        <article
          style={{
            maxWidth: "360px",
            background: "var(--surface-raised)",
            border: "2px solid var(--line)",
            borderRadius: "28px",
            padding: "22px",
          }}
        >
          <h3 className="serif">{title || "Your offer’s title"}</h3>
          <p className="p" style={{ marginTop: "6px" }}>
            {message || "What customers read in the app."}
          </p>
          <p className="sm" style={{ marginTop: "12px" }}>
            {summary}
          </p>
        </article>
        <p className="sm mu" style={{ maxWidth: "360px" }}>
          {KINDS.find((k) => k.key === kind)?.hint}
        </p>
      </div>
    </div>
  );
}
