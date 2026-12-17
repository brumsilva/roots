import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Icon } from "@/components/brand/icons";
import { STAMP_TILT, StampSticker } from "@/components/brand/stamps";
import { CustomerFix } from "@/components/staff/customer-fix";
import { PanelHeader } from "@/components/staff/panel-header";
import { dateAndClock } from "@/lib/format";
import { displayPhone } from "@/lib/phone";
import { uuidSchema } from "@/lib/schemas";
import type { CustomerEvent, ProgramBalance } from "@/lib/types";
import { isDomainError } from "@/server/api-errors";
import { customerDetail } from "@/server/loyalty";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Customer", robots: { index: false } };

const since = (iso: string) =>
  new Intl.DateTimeFormat("en-IE", { month: "long", year: "numeric", timeZone: "Europe/Dublin" }).format(new Date(iso));

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

function detail(event: CustomerEvent, programs: ProgramBalance[]): string {
  const program = programs.find((p) => p.id === event.program_id);
  if (event.event_type === "redemption") return `Free ${program?.itemName ?? "reward"} redeemed`;
  if (event.event_type === "adjustment") return `Fix: “${event.note ?? ""}”`;
  return "From the counter";
}

function MiniCard({ program }: { program: ProgramBalance }) {
  return (
    <div className="card" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <h2 className="st">{program.name}</h2>
        <span className="num">
          {program.progress} of {program.stampsRequired}
          {program.ready ? `, ${program.ready} free` : ""}
        </span>
      </div>
      <div className="mini" role="img" aria-label={`${program.progress} of ${program.stampsRequired} stamps`}>
        {Array.from({ length: program.stampsRequired }, (_, i) =>
          i < program.progress ? (
            <StampSticker key={i} size={24} tilt={STAMP_TILT[i % STAMP_TILT.length]} />
          ) : (
            <span key={i} className="vz" style={{ width: "22px", height: "22px" }} />
          ),
        )}
      </div>
      <p className="sm mu">{program.redeemed ? `${program.redeemed} redeemed so far` : "None redeemed yet"}</p>
    </div>
  );
}

async function Customer({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  await requireManagerPage();
  const parsed = uuidSchema.safeParse((await params).id);
  if (!parsed.success) notFound();
  const data = await customerDetail(parsed.data).catch((error: unknown) => {
    if (isDomainError(error)) notFound();
    throw error;
  });
  const { account, member, history } = data;
  const name = `${account.first_name} ${account.last_name}`;

  return (
    <>
      <PanelHeader
        field="var(--peach)"
        top={
          <Link
            className="foco"
            href={"/staff/customers" as Route}
            style={{
              display: "inline-flex",
              gap: "8px",
              alignItems: "center",
              minHeight: "44px",
              color: "inherit",
              fontWeight: "700",
              textDecoration: "none",
              marginBottom: "8px",
            }}
          >
            <Icon name="back" size={20} />
            Customers
          </Link>
        }
        title={name}
        line={`${account.email}, ${displayPhone(account.phone)}. Member since ${since(member.created_at)}.`}
        actions={<CustomerFix code={member.member_code} programs={member.programs} />}
        mascot={{ name: "walk", width: 199, height: 176, color: "var(--berry-print)" }}
      />
      <div
        style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: "16px" }}
      >
        {member.programs.map((program) => (
          <MiniCard key={program.id} program={program} />
        ))}
      </div>
      <div className="duo">
        <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0", flex: "3 1 560px" }}>
          <h2 className="tt">History</h2>
          {history.length ? (
            <div className="tw">
              <table className="tb" style={{ minWidth: "700px" }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "22%" }}>
                      When
                    </th>
                    <th scope="col" style={{ width: "14%" }}>
                      Card
                    </th>
                    <th scope="col" style={{ width: "12%" }}>
                      Stamps
                    </th>
                    <th scope="col" style={{ width: "16%" }}>
                      Who
                    </th>
                    <th scope="col" style={{ width: "36%" }}>
                      Detail
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((event) => (
                    <tr key={event.id}>
                      <td>{dateAndClock(event.created_at)}</td>
                      <td>{member.programs.find((p) => p.id === event.program_id)?.name ?? event.program_id}</td>
                      <td className="num">
                        <b>{signed(event.stamps_delta)}</b>
                      </td>
                      <td>{event.staff_name ?? "—"}</td>
                      <td className="mu">{detail(event, member.programs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p mu">No stamps yet. Their first visit shows up here.</p>
          )}
        </section>
        <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0", flex: "1 1 260px" }}>
          <h2 className="tt">Choices and data</h2>
          <div className="card" style={{ padding: "8px 20px" }}>
            <div className="li">
              <span style={{ flex: "1" }}>News and offers</span>
              <b>{member.marketing_opt_in ? "Yes" : "No"}</b>
            </div>
            <div className="li">
              <span style={{ flex: "1" }}>Reminder near the shop</span>
              <b>{member.location_opt_in ? "Yes" : "No"}</b>
            </div>
            <div className="li">
              <span style={{ flex: "1" }}>Wallet card</span>
              <b>{data.wallet ?? "No"}</b>
            </div>
          </div>
          <p className="sm mu">
            Only {account.first_name} can change these, in the app. If they ask you to delete their account, send them
            to You, Your data.
          </p>
        </section>
      </div>
    </>
  );
}

/** PainelCliente, with PtFix. */
export default function CustomerPage(props: PageProps<"/staff/customers/[id]">) {
  return (
    <Suspense fallback={null}>
      <Customer params={props.params} />
    </Suspense>
  );
}
