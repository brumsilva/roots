"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Mark } from "@/components/brand/mark";
import { ApiError, api } from "@/lib/api-client";
import { clock, plural, shortDate } from "@/lib/format";
import { lookFor, rewardWord } from "@/lib/program-look";
import type { CustomerEvent, ProgramBalance } from "@/lib/types";
import { useCustomer } from "./customer-context";
import { NavCliente } from "./nav-cliente";
import { PageHeader } from "./page-header";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function describe(event: CustomerEvent, program: ProgramBalance | undefined) {
  const word = program ? lookFor(program).word : "stamp";
  const served = event.staff_name ? `, with ${event.staff_name}` : "";
  switch (event.event_type) {
    case "purchase":
      return {
        title: event.stamps_delta === 1 ? capital(word) : plural(event.stamps_delta, word),
        line: `${clock(event.created_at)}${served}`,
      };
    case "redemption":
      return {
        title: `Free ${program ? rewardWord(program.reward) : word}`,
        line: `${clock(event.created_at)}${served}`,
      };
    default:
      return { title: "Correction", line: event.note ?? clock(event.created_at) };
  }
}

/** "+2", "−10" with a real minus sign. */
const signed = (delta: number) => (delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`);

/** design-handoff/source/Atividade, StHistEmpty and StHistError. API-C9. */
export function HistoryScreen() {
  const { profile } = useCustomer();
  const [events, setEvents] = useState<CustomerEvent[] | null>(null);
  const [failed, setFailed] = useState(false);

  const router = useRouter();
  const fetchEvents = useCallback(
    () =>
      api<{ events: CustomerEvent[] }>("/api/customer/activity").then(
        ({ events: list }) => {
          setEvents(list);
          setFailed(false);
        },
        (error: unknown) => {
          if (error instanceof ApiError && error.status === 401) router.replace("/app/start");
          setFailed(true);
        },
      ),
    [router],
  );

  useEffect(() => {
    void fetchEvents();
  }, [fetchEvents]);

  const retry = () => {
    setFailed(false);
    setEvents(null);
    void fetchEvents();
  };

  const programs = profile.member.programs;

  return (
    <div className="tela cli">
      <div className="rola">
        <PageHeader
          field="var(--terracotta)"
          back={{ href: "/app/card", label: "Back to Card", text: "Card" }}
          mascot={{ name: "walk", width: 131, height: 116, color: "#fcf4e2" }}
          title="History"
          line="Everything in and out of your cards."
        />
        {failed ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px", alignItems: "flex-start" }}>
            <p className="aviso p" role="alert">
              We couldn’t load your history. Your stamps are safe. Check your connection and try again.
            </p>
            <button type="button" className="brm-btn brm-btn-secondary brm-btn-md" onClick={retry}>
              Try again
            </button>
          </div>
        ) : events === null ? (
          <p className="sm mu" role="status">
            Loading your history…
          </p>
        ) : events.length === 0 ? (
          <div style={{ display: "grid", placeItems: "center" }}>
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "12px",
                textAlign: "center",
                padding: "24px 0",
              }}
            >
              <span className="bicho">
                <Mark name="walk" width={169} height={150} color="var(--berry-print)" />
              </span>
              <h2 className="dm">No stamps yet</h2>
              <p className="p mu" style={{ maxWidth: "260px" }}>
                Your first coffee, bowl or sandwich will show up here.
              </p>
            </div>
          </div>
        ) : (
          <>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {events.map((event) => {
                const program = programs.find((item) => item.id === event.program_id);
                const { title, line } = describe(event, program);
                return (
                  <li key={event.id} className="li">
                    <span className="tt num" style={{ width: "48px", flex: "none" }}>
                      {signed(event.stamps_delta)}
                    </span>
                    <div style={{ flex: "1", minWidth: 0 }}>
                      <h2 className="st">{title}</h2>
                      <p className="sm mu">{line}</p>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <p className="sm">{shortDate(event.created_at)}</p>
                      {event.balance_after === undefined ? null : (
                        <p className="sm mu num">balance {Math.max(0, event.balance_after)}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="sm mu" style={{ marginTop: "16px" }}>
              Something off? Talk to the team at the counter. Nothing is erased: a fix goes in as a new line.
            </p>
          </>
        )}
      </div>
      <NavCliente active="card" />
    </div>
  );
}
