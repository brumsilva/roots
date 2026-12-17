import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Wordmark } from "@/components/brand/mark";
import { PageHeader } from "@/components/customer/page-header";
import { NavBalcao } from "@/components/staff/nav-balcao";
import { StaffSignOut } from "@/components/staff/staff-sign-out";
import { clock, time24 } from "@/lib/format";
import type { StaffRole } from "@/lib/types";
import { activePromotions } from "@/server/loyalty";
import { currentLocation, onShiftToday, recordedToday } from "@/server/operations/shifts";
import { requireStaffPage } from "@/server/session";

export const metadata: Metadata = { title: "More", robots: { index: false } };

const ROLE: Record<StaffRole, string> = { owner: "Owner", manager: "Manager", barista: "Barista" };
const AVATAR = ["var(--terracotta)", "var(--berry-soft)", "var(--peach)", "var(--blush)"];

const shortName = (name: string | null) => {
  const [first = "Team", ...rest] = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const last = rest.at(-1);
  return last ? `${first} ${last.charAt(0)}.` : first;
};
const initialsOf = (who: string) =>
  who
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join("")
    .slice(0, 2)
    .toUpperCase();
const signed = (delta: number) => (delta > 0 ? `+${delta}` : `−${Math.abs(delta)}`);

async function More() {
  await connection();
  const staff = await requireStaffPage();
  const [onShift, recorded, offers, location] = await Promise.all([
    onShiftToday(),
    recordedToday(staff.id),
    activePromotions(),
    currentLocation(),
  ]);
  const me = shortName(staff.name);

  return (
    <div className="tela">
      <div className="rola">
        <PageHeader
          field="var(--berry-print)"
          tone="escuro"
          label={<Wordmark style={{ paddingTop: "2px" }} />}
          mascot={{ name: "zen", width: 114, height: 92, color: "var(--peach)" }}
          height={92}
          title="More"
          line={`${me}, ${ROLE[staff.role].toLowerCase()} at ${location.name}`}
        />
        <section>
          <h2 className="tt">On shift</h2>
          {onShift.length ? (
            onShift.map((shift, index) => (
              <div key={`${shift.staffId}-${shift.startsAt}`} className="li">
                <span className="av" style={{ background: AVATAR[index % AVATAR.length] }} aria-hidden="true">
                  {initialsOf(shift.who)}
                </span>
                <div style={{ flex: "1" }}>
                  <p className="st">{shift.staffId === staff.id ? `${shift.who}, you` : shift.who}</p>
                  <p className="sm mu">
                    {ROLE[shift.role]}, {new Date(shift.startsAt) > new Date() ? `from ${clock(shift.startsAt)} ` : ""}
                    until {clock(shift.endsAt)}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <p className="sm mu" style={{ marginTop: "8px" }}>
              Nobody is on the rota for today. A manager adds shifts in the panel.
            </p>
          )}
        </section>
        <section>
          <h2 className="tt">You recorded today</h2>
          {recorded.length ? (
            recorded.map((item) => (
              <div key={item.id} className="li">
                <div style={{ flex: "1" }}>
                  <p className="st">{item.what}</p>
                  <p className="sm mu">
                    {item.detail}, {time24(item.at)}
                  </p>
                </div>
                <span className="st num">{signed(item.delta)}</span>
              </div>
            ))
          ) : (
            <p className="sm mu" style={{ marginTop: "8px" }}>
              Nothing yet today. Stamps and stock you record show up here.
            </p>
          )}
        </section>
        <section>
          <h2 className="tt">Offers today</h2>
          {offers.length ? (
            offers.map((offer) => (
              <div key={offer.id} className="li">
                <div style={{ flex: "1" }}>
                  <p className="st">{offer.title}</p>
                  <p className="sm mu">{offer.message}</p>
                </div>
              </div>
            ))
          ) : (
            <p className="sm mu" style={{ marginTop: "8px" }}>
              No offers running today.
            </p>
          )}
        </section>
        <StaffSignOut />
      </div>
      <NavBalcao active="more" />
    </div>
  );
}

/** BalcaoMais. */
export default function MorePage() {
  return (
    <Suspense fallback={<div className="tela" aria-busy="true" />}>
      <More />
    </Suspense>
  );
}
