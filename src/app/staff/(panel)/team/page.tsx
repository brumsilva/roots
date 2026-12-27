import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AddShift } from "@/components/staff/add-shift";
import { ClockPanel } from "@/components/staff/clock-panel";
import { type TeamRow, TeamScreen } from "@/components/staff/team-screen";
import { dublinDay, shortDate } from "@/lib/format";
import { hoursText } from "@/lib/offers";
import { aloneText, lastSeen, rotaTicks, shiftBars, teamLine } from "@/lib/team";
import { whoIsIn } from "@/server/operations/clock";
import { currentLocation } from "@/server/operations/shifts";
import { shiftsToday, teamMembers } from "@/server/operations/team";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Team", robots: { index: false } };

const AVATAR = ["var(--blush)", "var(--peach)", "var(--terracotta)", "var(--berry-soft)"];
const BAR = ["var(--terracotta)", "var(--berry-soft)", "var(--peach)", "var(--blush)"];

const RULES: [string, boolean, boolean, boolean][] = [
  ["Add stamps and redeem rewards", true, true, true],
  ["Count stock and tick off tasks", true, true, true],
  ["Fix a balance, with a reason", true, true, false],
  ["Change products, prices and offers", true, true, false],
  ["Send notifications", true, true, false],
  ["Invite people and turn off access", true, true, false],
  ["Change loyalty rules and settings", true, false, false],
];

function Yes() {
  return (
    <span style={{ display: "inline-flex", gap: "6px", alignItems: "center" }}>
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={{ flex: "none" }}
      >
        <path d="M5 12.5 10 17l9-10" />
      </svg>
      Yes
    </span>
  );
}

const initialsOf = (who: string) =>
  who === "No name yet"
    ? "?"
    : who
        .replace(/\./g, "")
        .split(/\s+/)
        .map((part) => part[0] ?? "")
        .join("")
        .slice(0, 2)
        .toUpperCase();

async function Team() {
  await connection();
  const me = await requireManagerPage();
  const now = new Date();
  const [members, shifts, location, inNow] = await Promise.all([
    teamMembers(),
    shiftsToday(),
    currentLocation(),
    whoIsIn(),
  ]);
  const today = dublinDay(now);
  const shiftOf = new Map(shifts.map((s) => [s.staffId, s]));
  const rows: TeamRow[] = members.map((m, i) => {
    const shift = shiftOf.get(m.id);
    return {
      id: m.id,
      who: m.who,
      initials: initialsOf(m.who),
      colour: AVATAR[i % AVATAR.length]!,
      role: m.role,
      active: m.active,
      today: !m.active ? "No access" : shift ? hoursText(shift.starts, shift.ends) : "Off",
      seen: lastSeen(
        m.lastSeenAt,
        now,
        !!m.lastSeenAt && dublinDay(new Date(m.lastSeenAt)) === today,
        m.lastSeenAt ? shortDate(m.lastSeenAt) : "",
      ),
      lock: m.id === me.id ? "you" : m.role === "owner" && me.role !== "owner" ? "owner" : null,
    };
  });
  const active = members.filter((m) => m.active);
  const bars = shiftBars(shifts, location.opensAt, location.closesAt);
  const ticks = rotaTicks(location.opensAt, location.closesAt);

  return (
    <>
      <TeamScreen
        line={`${teamLine(active.length, new Set(active.map((m) => m.role)).size)} Turn off access and it stops right away.`}
        rows={rows}
        side={
          <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0", flex: "2 1 320px" }}>
            <h2 className="tt">Today’s shifts</h2>
            <div className="card" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
              <div className="sm mu num" style={{ display: "flex", justifyContent: "space-between" }}>
                {ticks.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
              {bars.map((bar, i) => (
                <div
                  key={`${bar.who}-${i}`}
                  style={{ height: "48px", position: "relative", background: "var(--surface)", borderRadius: "12px" }}
                >
                  <div
                    className="sm"
                    style={{
                      position: "absolute",
                      left: `${bar.left}%`,
                      width: `${bar.width}%`,
                      height: "100%",
                      background: BAR[i % BAR.length],
                      color: "var(--on-accent)",
                      borderRadius: "12px",
                      padding: "0 12px",
                      display: "flex",
                      alignItems: "center",
                      fontWeight: "700",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                    }}
                  >
                    {bar.who}
                  </div>
                </div>
              ))}
              <p className="sm mu">{aloneText(shifts, location.opensAt, location.closesAt)}</p>
            </div>
            <AddShift
              people={active.map((m) => ({ id: m.id, who: m.who }))}
              today={today}
              opensAt={location.opensAt}
              closesAt={location.closesAt}
            />
          </section>
        }
      />
      <ClockPanel
        whoIsIn={inNow.filter((p) => p.state !== "off").map((p) => ({ ...p, state: p.state }))}
        people={active.map((m) => ({ id: m.id, who: m.who }))}
      />
      <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
        <h2 className="tt">What each role can do</h2>
        <div className="tw">
          <table className="tb" style={{ minWidth: "640px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "43%" }}>
                  Action
                </th>
                <th scope="col" style={{ width: "19%" }}>
                  Owner
                </th>
                <th scope="col" style={{ width: "19%" }}>
                  Manager
                </th>
                <th scope="col" style={{ width: "19%" }}>
                  Barista
                </th>
              </tr>
            </thead>
            <tbody>
              {RULES.map(([action, ...can]) => (
                <tr key={action}>
                  <th scope="row">{action}</th>
                  {can.map((yes, i) => (
                    <td key={i}>{yes ? <Yes /> : <span className="mu">No</span>}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** PainelEquipe with PtInvite and PtOff. */
export default function TeamPage() {
  return (
    <Suspense fallback={null}>
      <Team />
    </Suspense>
  );
}
