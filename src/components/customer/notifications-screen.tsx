"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Mark } from "@/components/brand/mark";
import { api } from "@/lib/api-client";
import { whenShort } from "@/lib/format";
import { lookFor, rewardWord } from "@/lib/program-look";
import type { CustomerEvent } from "@/lib/types";
import { useCustomer } from "./customer-context";
import { NavCliente } from "./nav-cliente";
import { PageHeader } from "./page-header";

type Message = { id: string; title: string; body: string; created_at: string };

/**
 * design-handoff/source/Avisos and StNotifEmpty: offers running now on top, then what happened
 * on the cards, newest first. Built from the promotions, the card history and the café's messages (API-C9, API-C10).
 */
export function NotificationsScreen() {
  const { profile, promotions } = useCustomer();
  const [events, setEvents] = useState<CustomerEvent[] | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);

  useEffect(() => {
    let live = true;
    api<{ events: CustomerEvent[] }>("/api/customer/activity")
      .then(
        ({ events: list }) =>
          live && setEvents(list.filter((event) => event.event_type !== "adjustment" || event.stamps_delta > 0)),
      )
      .catch(() => live && setEvents([]));
    api<{ messages: Message[] }>("/api/customer/messages")
      .then(({ messages: list }) => live && setMessages(list))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const programs = profile.member.programs;
  const empty = promotions.length === 0 && messages.length === 0 && events !== null && events.length === 0;
  // Messages from the café sit in the same list as the stamps, by date.
  const feed = [
    ...(events ?? []).map((event) => ({ kind: "event" as const, at: event.created_at, event })),
    ...messages.map((message) => ({ kind: "message" as const, at: message.created_at, message })),
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <div className="tela cli">
      <div className="rola">
        <PageHeader
          field="var(--blush)"
          back={{ href: "/app", label: "Back to Home", text: "Home" }}
          mascot={{ name: "corre", width: 141, height: 116, color: "var(--berry-print)", motion: "corre" }}
          title="Notifications"
        />
        {empty ? (
          <div style={{ display: "grid", placeItems: "center", padding: "24px 0" }}>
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
              <span className="bicho flutua">
                <Mark name="zen" width={161} height={130} color="var(--berry-print)" />
              </span>
              <h2 className="dm">All quiet</h2>
              <p className="p mu" style={{ maxWidth: "260px" }}>
                Stamps, rewards and offers will show up here.
              </p>
            </div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            {promotions.map((promotion) => (
              <article
                key={promotion.id}
                style={{
                  background: "var(--peach)",
                  color: "var(--on-accent)",
                  borderRadius: "28px",
                  padding: "18px 20px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
                  <h2 className="serif">{promotion.title}</h2>
                  <span className="sm">now</span>
                </div>
                <p className="p">{promotion.message}</p>
              </article>
            ))}
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {feed.map((item) => {
                if (item.kind === "message") {
                  return (
                    <li key={item.message.id} className="li">
                      <div style={{ flex: "1", minWidth: 0 }}>
                        <h2 className="st">{item.message.title}</h2>
                        <p className="sm mu">{item.message.body}</p>
                      </div>
                      <span className="sm mu">{whenShort(item.message.created_at)}</span>
                    </li>
                  );
                }
                const { event } = item;
                const program = programs.find((item) => item.id === event.program_id);
                const goal = program?.stampsRequired ?? 10;
                const balance = Math.max(0, event.balance_after ?? 0);
                const onCard = balance % goal;
                const redeemed = event.event_type === "redemption";
                const filled = !redeemed && onCard === 0 && balance > 0;
                const word = program ? lookFor(program).word : "";
                const title = redeemed
                  ? `Free ${program ? rewardWord(program.reward) : "treat"} enjoyed`
                  : `+${event.stamps_delta} ${event.stamps_delta === 1 ? "stamp" : "stamps"} on your ${word ? `${word} ` : ""}card`;
                const line = redeemed
                  ? "Your next card has started."
                  : filled
                    ? `Card full. Your free ${program ? rewardWord(program.reward) : "treat"} is ready.`
                    : `That makes ${onCard} of ${goal}.`;
                return (
                  <li key={event.id} className="li">
                    <div style={{ flex: "1", minWidth: 0 }}>
                      <h2 className="st">{title}</h2>
                      <p className="sm mu">{line}</p>
                    </div>
                    <span className="sm mu">{whenShort(event.created_at)}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <div
          className="card"
          style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "flex-start" }}
        >
          <p className="p">You choose what reaches your phone.</p>
          <Link href="/app/you" className="brm-btn brm-btn-secondary brm-btn-md lk">
            Choose notifications
          </Link>
        </div>
      </div>
      <NavCliente active="home" />
    </div>
  );
}
