import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AUDIENCE_LABEL, MessagesScreen, type SentRow } from "@/components/staff/messages-screen";
import { PanelHeader } from "@/components/staff/panel-header";
import { clock, dublinDay, time24 } from "@/lib/format";
import { scheduleJobs } from "@/server/message-effects";
import { automaticMessages, isQuietHour, listCampaigns, messageLimits, reachAll } from "@/server/operations/campaigns";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Notifications", robots: { index: false } };

const TZ = "Europe/Dublin";
const dayLabel = (iso: string) =>
  new Intl.DateTimeFormat("en-IE", { weekday: "short", day: "numeric", month: "short", timeZone: TZ })
    .format(new Date(iso))
    .replace(",", "");

async function Messages() {
  await connection();
  await requireManagerPage();
  scheduleJobs();
  const now = new Date();
  const [reach, campaigns, automatic, limits] = await Promise.all([
    reachAll(),
    listCampaigns(),
    automaticMessages(),
    messageLimits(),
  ]);
  const today = dublinDay(now);
  const sent: SentRow[] = campaigns.map((c) => {
    const audience = c.audience === "everyone" ? "Everyone" : AUDIENCE_LABEL[c.audience];
    const count = c.status === "sent" ? c.reach : c.status === "scheduled" ? reach[c.audience] : null;
    return {
      id: c.id,
      title: c.title,
      when: `${dublinDay(new Date(c.sendAt)) === today ? "Today" : dayLabel(c.sendAt)}, ${clock(c.sendAt)}`,
      who: count === null ? audience : `${audience}, ${count}`,
      scheduled: c.status === "scheduled",
      status: c.status === "sent" ? `Sent by ${c.who}` : c.status === "cancelled" ? `Cancelled by ${c.who}` : "",
    };
  });

  return (
    <>
      <PanelHeader
        field="var(--terracotta)"
        title="Notifications"
        line="Write it, pick who gets it, and send."
        mascot={{ name: "corre", width: 214, height: 176, color: "var(--surface)", motion: "corre" }}
      />
      <MessagesScreen
        reach={reach}
        sent={sent}
        automatic={automatic}
        clockNow={time24(now)}
        quietNow={isQuietHour(now, limits)}
        limits={limits}
        tomorrow={dublinDay(new Date(now.getTime() + 86_400_000))}
      />
    </>
  );
}

/** PainelNotificacoes with PtSend. */
export default function MessagesPage() {
  return (
    <Suspense fallback={null}>
      <Messages />
    </Suspense>
  );
}
