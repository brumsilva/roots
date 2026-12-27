import type { Metadata, Route } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { EmptyCup } from "@/components/brand/cup";
import { type NeedsRow, NeedsList } from "@/components/staff/needs-list";
import { PanelHeader } from "@/components/staff/panel-header";
import { StampsChart } from "@/components/staff/stamps-chart";
import { euroCents } from "@/lib/format";
import { overview } from "@/server/operations/overview";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Overview", robots: { index: false } };

const TZ = "Europe/Dublin";
const hourNow = () =>
  Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(new Date()));
const minutesNow = () => {
  const [h = "0", m = "0"] = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: TZ,
  })
    .format(new Date())
    .split(":");
  return Number(h) * 60 + Number(m);
};
const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
/** "17:00" → "5pm", "07:30" → "7:30am". */
const at = (hhmm: string) => {
  const hours = Number(hhmm.slice(0, 2));
  const minutes = hhmm.slice(3, 5);
  return `${hours % 12 || 12}${minutes === "00" ? "" : `:${minutes}`}${hours < 12 ? "am" : "pm"}`;
};

function Stat({ value, label, line }: { value: string; label: string; line: string }) {
  return (
    <div className="card" style={{ padding: "20px" }}>
      <p className="dm num" style={{ fontSize: "48px" }}>
        {value}
      </p>
      <p className="st" style={{ marginTop: "10px" }}>
        {label}
      </p>
      <p className="sm mu">{line}</p>
    </div>
  );
}

const FIRST_DAY: NeedsRow[] = [
  {
    icon: "gift",
    field: "var(--peach)",
    title: "Check the loyalty rules",
    detail: "Coffee, bowls and sandwiches",
    href: "/staff/loyalty",
    action: "Open",
  },
  {
    icon: "cup",
    field: "var(--blush)",
    title: "Add your menu",
    detail: "Prices, photos and allergens",
    href: "/staff/products",
    action: "Open",
  },
  {
    icon: "users",
    field: "var(--berry-soft)",
    title: "Invite the team",
    detail: "They add stamps from their phones",
    href: "/staff/team",
    action: "Open",
  },
];

async function Overview() {
  await connection();
  const staff = await requireManagerPage();
  const data = await overview();
  const first = staff.name?.trim().split(/\s+/)[0];
  const hour = hourNow();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const today = new Intl.DateTimeFormat("en-IE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: TZ,
  }).format(new Date());
  const now = minutesNow();
  const open = now >= toMinutes(data.location.opensAt) && now < toMinutes(data.location.closesAt);
  const hours = open
    ? `Open until ${at(data.location.closesAt)}.`
    : now < toMinutes(data.location.opensAt)
      ? `Opens at ${at(data.location.opensAt)}.`
      : "Closed for today.";

  const needs: NeedsRow[] = data.needsYou.map((item) =>
    item.kind === "stock"
      ? {
          icon: "box",
          field: "var(--terracotta)",
          title: item.title,
          detail: item.detail,
          href: "/staff/stock",
          action: "Restock",
        }
      : item.kind === "clock"
        ? {
            icon: "clock",
            field: "var(--berry-soft)",
            title: item.title,
            detail: item.detail,
            href: "/staff/team",
            action: "Check",
          }
        : item.kind === "offers"
          ? {
              icon: "tag",
              field: "var(--peach)",
              title: item.title,
              detail: item.detail,
              href: "/staff/offers",
              action: "Review",
            }
          : {
              icon: "list",
              field: "var(--blush)",
              title: item.title,
              detail: item.detail,
              href: "/staff/activity",
              action: "View",
            },
  );

  return (
    <>
      <PanelHeader
        field="var(--blush)"
        title={first ? `${greeting}, ${first}` : greeting}
        line={`${today.replace(",", "")}. ${hours}`}
        actions={
          <Link href={"/staff/counter" as Route} className="brm-btn brm-btn-secondary brm-btn-md lk">
            Open the counter
          </Link>
        }
        mascot={{ name: "danca", width: 173, height: 176, color: "var(--berry-print)", motion: "danca" }}
      />
      {data.hasStamps ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "28px" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))",
              gap: "16px",
            }}
          >
            <Stat value={String(data.cardsIssued)} label="Cards issued" line={`${data.newThisWeek} this week`} />
            <Stat value={`${data.returningPct}%`} label="Customers who return" line="2 purchases or more" />
            <Stat value={String(data.rewardsRedeemed)} label="Rewards redeemed" line="Since the start" />
            <Stat
              value={data.rewardCostCents === null ? "—" : euroCents(data.rewardCostCents)}
              label="Cost of free coffees"
              line={
                data.unitCostCents === null
                  ? "Add the cost of a coffee in Settings"
                  : `${euroCents(data.unitCostCents)} per regular coffee`
              }
            />
          </div>
          <div className="duo">
            <section
              style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0", flex: "3 1 420px" }}
            >
              <h2 className="tt">Stamps per day</h2>
              <StampsChart days={data.stampsPerDay} />
            </section>
            <section
              style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0", flex: "2 1 340px" }}
            >
              <h2 className="tt">Needs you</h2>
              {needs.length ? (
                <NeedsList rows={needs} />
              ) : (
                <div className="card" style={{ padding: "20px" }}>
                  <p className="p mu">
                    Nothing needs you right now. Stock, tasks and offers show up here when they do.
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        <div className="duo">
          <div
            style={{
              flex: "1 1 320px",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
              alignItems: "flex-start",
            }}
          >
            <div>
              <EmptyCup />
            </div>
            <h2 className="tt">No stamps yet</h2>
            <p className="p mu">Numbers show up here after the first sale at the counter.</p>
          </div>
          <div style={{ flex: "2 1 420px" }}>
            <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
              <h2 className="tt">Before you open</h2>
              <NeedsList rows={FIRST_DAY} />
            </section>
          </div>
        </div>
      )}
    </>
  );
}

/** PainelGeral, with PtEmpty on the first day. */
export default function OverviewPage() {
  return (
    <Suspense fallback={null}>
      <Overview />
    </Suspense>
  );
}
