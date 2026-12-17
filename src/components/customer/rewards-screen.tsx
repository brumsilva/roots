"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Mark, type MarkName, Wordmark } from "@/components/brand/mark";
import { StampSticker } from "@/components/brand/stamps";
import { Wave } from "@/components/brand/wave";
import { api } from "@/lib/api-client";
import { dayMonth, plural } from "@/lib/format";
import { lookFor, rewardWord } from "@/lib/program-look";
import type { CustomerEvent, ProgramBalance } from "@/lib/types";
import { useCustomer } from "./customer-context";
import { NavCliente } from "./nav-cliente";
import { PageHeader } from "./page-header";

const STEPS: { title: string; line: string; field: string; mascot: MarkName; size: [number, number] }[] = [
  {
    title: "Pay and show your code",
    line: "Every coffee, bowl and sandwich counts.",
    field: "var(--blush)",
    mascot: "run",
    size: [91, 66],
  },
  {
    title: "We add the stamp",
    line: "One each, on the right card.",
    field: "var(--peach)",
    mascot: "garcom",
    size: [81, 66],
  },
  {
    title: "Fill it, it’s free",
    line: "Ask at the counter. Extra stamps start the next card.",
    field: "var(--terracotta)",
    mascot: "danca",
    size: [65, 66],
  },
];

/** "3 coffees to go" without the number, which is the big digit; "coffee to go" for one. */
function toGoWords(count: number, word: string) {
  return `${plural(count, word).replace(/^\d+\s/, "")} to go`;
}

function Band({ program, next }: { program: ProgramBalance; next: string }) {
  const look = lookFor(program);
  const ready = program.ready > 0;
  const field = ready ? "var(--terracotta)" : look.field;
  const text = ready ? "var(--on-accent)" : look.text;
  const toGo = program.stampsRequired - program.progress;
  const digit = Math.min(10, ready ? program.ready : toGo);
  const big = program.stampsRequired <= 7;
  const shown = ready ? program.stampsRequired : program.progress;
  return (
    <Link className="faixa foco" href={`/app?card=${program.id}` as Route} style={{ background: field, color: text }}>
      <Mark name={`d${digit}` as MarkName} height={104} />
      <span style={{ flex: "1", minWidth: "0", display: "flex", flexDirection: "column", gap: "8px" }}>
        <span className="tt">{ready ? `free ${rewardWord(program.reward)} ready` : toGoWords(toGo, look.word)}</span>
        <span className="sm">{program.reward}</span>
        <span className="mini" role="img" aria-label={`${shown} of ${program.stampsRequired} stamps`}>
          {Array.from({ length: program.stampsRequired }, (_, index) =>
            index < shown ? (
              <StampSticker key={index} size={big ? 30 : 22} />
            ) : (
              <span
                key={index}
                className="vz"
                style={{ width: big ? "28px" : "20px", height: big ? "28px" : "20px" }}
              />
            ),
          )}
        </span>
      </span>
      <Wave fill={next} />
    </Link>
  );
}

/** design-handoff/source/Premios: the three cards, how it works, and rewards already used. */
export function RewardsScreen() {
  const { profile } = useCustomer();
  const programs = profile.member.programs;
  const [enjoyed, setEnjoyed] = useState<CustomerEvent[]>([]);

  useEffect(() => {
    let live = true;
    api<{ events: CustomerEvent[] }>("/api/customer/activity")
      .then(({ events }) => live && setEnjoyed(events.filter((event) => event.event_type === "redemption")))
      .catch(() => undefined); // The list is a nice-to-have; the cards above are what matter.
    return () => {
      live = false;
    };
  }, []);

  const fieldOf = (program: ProgramBalance) => (program.ready > 0 ? "var(--terracotta)" : lookFor(program).field);

  return (
    <div className="tela cli">
      <div className="rola" style={{ gap: "26px" }}>
        <PageHeader
          field="var(--surface)"
          label={<Wordmark style={{ paddingTop: "2px" }} />}
          mascot={{ name: "danca", width: 102, height: 104, color: "var(--berry-print)" }}
          height={104}
          title="Rewards"
        />
        <section className="fixo" style={{ marginTop: "-26px" }}>
          {programs.map((program, index) => (
            <Band
              key={program.id}
              program={program}
              next={programs[index + 1] ? fieldOf(programs[index + 1]!) : "var(--surface)"}
            />
          ))}
        </section>
        <section style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <h2 className="tt">How it works</h2>
          {STEPS.map((step) => (
            <div key={step.title} style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <span
                style={{
                  flex: "none",
                  width: "92px",
                  height: "92px",
                  borderRadius: "50%",
                  background: step.field,
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <Mark name={step.mascot} width={step.size[0]} height={step.size[1]} color="var(--berry-print)" />
              </span>
              <div>
                <h3 className="st">{step.title}</h3>
                <p className="p mu">{step.line}</p>
              </div>
            </div>
          ))}
        </section>
        {enjoyed.length > 0 ? (
          <section>
            <h2 className="tt">Already enjoyed</h2>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {enjoyed.map((event) => {
                const program = programs.find((item) => item.id === event.program_id);
                const product = program ? lookFor(program).product : "coffee";
                return (
                  <li key={event.id} className="li">
                    {/* eslint-disable-next-line @next/next/no-img-element -- fixed-colour product art */}
                    <img src={`/brand/${product}.svg`} width={44} height={44} alt="" style={{ flex: "none" }} />
                    <div style={{ flex: "1" }}>
                      <p className="st">Free {program ? rewardWord(program.reward) : "treat"}</p>
                      <p className="sm mu">
                        {dayMonth(event.created_at)}
                        {event.staff_name ? `, with ${event.staff_name}` : ""}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        <p className="sm mu">Stamps don’t expire. Any coffee earns one. Extras on a free coffee are paid separately.</p>
      </div>
      <NavCliente active="rewards" />
    </div>
  );
}
