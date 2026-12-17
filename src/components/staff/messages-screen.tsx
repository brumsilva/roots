"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import { limitsText, quietAtTime, quietError } from "@/lib/messages";

type Audience = "everyone" | "close" | "away" | "reward";
type Channel = "app" | "wallet";
type AutoKey = "one_to_go" | "reward_ready" | "missed_you" | "birthday";

export const AUDIENCE_LABEL: Record<Audience, string> = {
  everyone: "Everyone who said yes",
  close: "1 or 2 stamps away",
  away: "Away 30 days",
  reward: "Reward waiting",
};
const AUDIENCES = Object.keys(AUDIENCE_LABEL) as Audience[];

const AUTO: Record<AutoKey, { title: string; when: string }> = {
  one_to_go: { title: "One stamp to go", when: "A card is one stamp from full" },
  reward_ready: { title: "Reward ready", when: "A card is full" },
  missed_you: { title: "We’ve missed you", when: "30 days without a visit" },
  birthday: { title: "Happy birthday", when: "On their birthday" },
};

export type SentRow = { id: string; title: string; when: string; who: string; status: string; scheduled: boolean };

const plural = (n: number) => `${n} ${n === 1 ? "person" : "people"}`;

/** "Fri 18 Dec at 10:30am" for a café-time day and time. */
function laterText(day: string, time: string) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!, 12));
  const label = new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(date)
    .replace(",", "");
  const hour = Number(time.slice(0, 2));
  const minutes = time.slice(3, 5);
  return `${label} at ${hour % 12 || 12}${minutes === "00" ? "" : `:${minutes}`}${hour < 12 ? "am" : "pm"}`;
}

/** PainelNotificacoes with PtSend. */
export function MessagesScreen(props: {
  reach: Record<Audience, number>;
  sent: SentRow[];
  automatic: { key: AutoKey; enabled: boolean; reach: number | null }[];
  clockNow: string;
  quietNow: boolean;
  limits: { weekly: number; quietFrom: string; quietUntil: string };
  tomorrow: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<Audience>("everyone");
  const [channels, setChannels] = useState<Channel[]>(["app", "wallet"]);
  const [later, setLater] = useState(false);
  const [day, setDay] = useState(props.tomorrow);
  const [time, setTime] = useState("10:30");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [auto, setAuto] = useState(props.automatic);
  const dialog = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!confirm) return;
    dialog.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setConfirm(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm]);

  const edit =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setDone("");
      setFailure(null);
    };
  const quiet = later ? quietAtTime(time, props.limits) : props.quietNow;
  const empty = !title.trim() || !body.trim();
  const reach = channels.length ? props.reach[audience] : 0;
  const error = quiet
    ? later
      ? quietError(props.limits)
      : "It’s quiet hours now. Pick Later."
    : !channels.length
      ? "Pick at least one place to send it."
      : empty
        ? "Write a title and a message."
        : "";
  const action = later ? "Schedule" : "Send now";

  const send = async () => {
    setBusy(true);
    try {
      const result = await api<{ reach: number; status: string }>("/api/staff/campaigns", {
        body: { title, body, audience, channels, later: later ? { day, time } : null },
      });
      setDone(later ? `Scheduled for ${laterText(day, time)}.` : `On its way to ${plural(result.reach)}.`);
      setTitle("");
      setBody("");
      setConfirm(false);
      router.refresh();
    } catch (caught) {
      setFailure(caught instanceof ApiError && !caught.retryable ? caught.message : NO_ANSWER);
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (row: SentRow) => {
    try {
      await api(`/api/staff/campaigns/${row.id}`, { method: "PATCH", body: { status: "cancelled" } });
      setDone(`“${row.title}” won’t go out.`);
      router.refresh();
    } catch (caught) {
      setDone(caught instanceof ApiError && !caught.retryable ? caught.message : NO_ANSWER);
    }
  };

  const toggle = async (key: AutoKey, enabled: boolean) => {
    setAuto((all) => all.map((a) => (a.key === key ? { ...a, enabled } : a)));
    try {
      await api("/api/staff/campaigns/automatic", { method: "PATCH", body: { key, enabled } });
    } catch (caught) {
      setAuto((all) => all.map((a) => (a.key === key ? { ...a, enabled: !enabled } : a)));
      setDone(caught instanceof ApiError && !caught.retryable ? caught.message : NO_ANSWER);
    }
  };

  return (
    <>
      {done ? (
        <p className="aviso p" role="status">
          <b>{done}</b>
        </p>
      ) : null}
      <div className="duo">
        <section style={{ flex: "3 1 440px", minWidth: "0", display: "flex", flexDirection: "column", gap: "20px" }}>
          <h2 className="tt">New message</h2>
          <label className="campo">
            <span style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Title</span>
              <span className="mu num" style={{ fontWeight: "400" }}>
                {title.length} of 40
              </span>
            </span>
            <input
              className="inp"
              type="text"
              maxLength={40}
              placeholder="e.g. Sandwiches count twice"
              value={title}
              onChange={(e) => edit(setTitle)(e.target.value)}
            />
          </label>
          <label className="campo">
            <span style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Message</span>
              <span className="mu num" style={{ fontWeight: "400" }}>
                {body.length} of 120
              </span>
            </span>
            <textarea
              className="inp"
              rows={3}
              maxLength={120}
              placeholder="e.g. Wednesday from 12pm to 2pm, every sandwich earns 2 stamps."
              value={body}
              onChange={(e) => edit(setBody)(e.target.value)}
            />
          </label>
          <div className="campo">
            <span>Who gets it</span>
            <div className="ch">
              {AUDIENCES.map((a) => (
                <Chip key={a} tone="neutral" selected={audience === a} onToggle={() => edit(setAudience)(a)}>
                  {AUDIENCE_LABEL[a]}
                </Chip>
              ))}
            </div>
          </div>
          <div className="campo">
            <span>Where</span>
            <div className="ch">
              {(["app", "wallet"] as const).map((c) => (
                <Chip
                  key={c}
                  tone="peach"
                  selected={channels.includes(c)}
                  onToggle={() =>
                    edit(setChannels)(channels.includes(c) ? channels.filter((x) => x !== c) : [...channels, c])
                  }
                >
                  {c === "app" ? "iPhone app" : "Wallet card"}
                </Chip>
              ))}
            </div>
          </div>
          <div className="campo">
            <span>When</span>
            <div className="ch">
              <Chip tone="peach" selected={!later} onToggle={() => edit(setLater)(false)}>
                Now
              </Chip>
              <Chip tone="peach" selected={later} onToggle={() => edit(setLater)(true)}>
                Later
              </Chip>
            </div>
          </div>
          {later ? (
            <div className="g2">
              <label className="campo">
                Day
                <input className="inp" type="date" value={day} onChange={(e) => edit(setDay)(e.target.value)} />
              </label>
              <label className="campo">
                Time
                <input className="inp" type="time" value={time} onChange={(e) => edit(setTime)(e.target.value)} />
              </label>
            </div>
          ) : null}
          <div className="ch">
            <Button variant="primary" size="md" onClick={() => setConfirm(true)} disabled={!!error || busy}>
              {action}
            </Button>
            {error || failure ? (
              <p className="err" role="alert">
                {failure ?? error}
              </p>
            ) : null}
          </div>
        </section>
        <section style={{ flex: "2 1 340px", minWidth: "0", display: "flex", flexDirection: "column", gap: "14px" }}>
          <h2 className="tt">Preview</h2>
          <div
            style={{
              background: "var(--mauve)",
              color: "var(--on-accent)",
              borderRadius: "28px",
              padding: "40px 20px 28px",
              display: "flex",
              flexDirection: "column",
              gap: "28px",
              maxWidth: "420px",
            }}
          >
            <p className="dl num" style={{ textAlign: "center" }}>
              {later ? time : props.clockNow}
            </p>
            <div style={{ background: "#fffaf0", borderRadius: "16px", padding: "14px", display: "flex", gap: "12px" }}>
              <Image
                src="/icon-192.png"
                alt="Roots app icon"
                width={44}
                height={44}
                style={{ flex: "none", borderRadius: "10px" }}
              />
              <div style={{ minWidth: "0", overflowWrap: "anywhere" }}>
                <p className="st">{title || "Your title"}</p>
                <p className="sm">{body || "Your message shows here."}</p>
              </div>
            </div>
          </div>
          <div className="card" style={{ maxWidth: "420px", padding: "20px" }}>
            <p className="p">
              <span className="tt num">{plural(reach)}</span> can get this
            </p>
            <p className="sm mu" style={{ marginTop: "6px" }}>
              Only people who asked for offers. {limitsText(props.limits.weekly, props.limits)} Delivery depends on each
              phone.
            </p>
          </div>
        </section>
      </div>
      <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
        <h2 className="tt">Sent and scheduled</h2>
        {props.sent.length ? (
          <div className="tw">
            <table className="tb" style={{ minWidth: "640px" }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "34%" }}>
                    Message
                  </th>
                  <th scope="col" style={{ width: "24%" }}>
                    When
                  </th>
                  <th scope="col" style={{ width: "22%" }}>
                    Who
                  </th>
                  <th scope="col" style={{ width: "20%" }}>
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {props.sent.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.title}</th>
                    <td>{row.when}</td>
                    <td>{row.who}</td>
                    <td>
                      {row.scheduled ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void cancel(row)}
                          aria-label={`Cancel “${row.title}”`}
                        >
                          Cancel
                        </Button>
                      ) : (
                        <span className={row.status.startsWith("Cancelled") ? "mu" : undefined}>{row.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p mu">Nothing sent yet.</p>
        )}
      </section>
      <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
        <h2 className="tt">Automatic</h2>
        <div className="tw">
          <table className="tb" style={{ minWidth: "640px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "28%" }}>
                  Message
                </th>
                <th scope="col" style={{ width: "28%" }}>
                  Goes out when
                </th>
                <th scope="col" style={{ width: "30%" }}>
                  Reach
                </th>
                <th scope="col" style={{ width: "14%" }}>
                  On
                </th>
              </tr>
            </thead>
            <tbody>
              {auto.map((a) => (
                <tr key={a.key}>
                  <th scope="row">{AUTO[a.key].title}</th>
                  <td>{AUTO[a.key].when}</td>
                  <td>{a.reach === null ? "Sign-up doesn’t ask for it" : `${plural(a.reach)} today`}</td>
                  <td>
                    <input
                      className="sw"
                      type="checkbox"
                      role="switch"
                      aria-label={AUTO[a.key].title}
                      checked={a.enabled}
                      disabled={a.key === "birthday"}
                      onChange={(e) => void toggle(a.key, e.target.checked)}
                      style={a.key === "birthday" ? { opacity: ".4", cursor: "not-allowed" } : undefined}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {confirm ? (
        <div
          className="veu"
          style={{ position: "fixed" }}
          onClick={(e) => e.target === e.currentTarget && setConfirm(false)}
        >
          <section
            ref={dialog}
            className="dlg"
            role="dialog"
            aria-modal="true"
            aria-label={`${later ? "Schedule for" : "Send to"} ${plural(reach)}?`}
            style={{ color: "var(--ink)" }}
          >
            <h2 className="tt">
              {later ? "Schedule for" : "Send to"} {plural(reach)}?
            </h2>
            <div className="card">
              <p className="st">{title}</p>
              <p className="p">{body}</p>
            </div>
            <p className="p mu">
              {later
                ? `It goes out on ${laterText(day, time)}. You can cancel until then.`
                : "It goes out right away and can’t be taken back."}
            </p>
            <div className="ch">
              <Button variant="primary" size="md" onClick={() => void send()} disabled={busy}>
                {action}
              </Button>
              <Button variant="ghost" size="md" onClick={() => setConfirm(false)}>
                Keep editing
              </Button>
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
