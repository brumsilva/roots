"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { PendingOperation } from "@/components/pending-operation";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import { time24 } from "@/lib/format";
import { lookFor } from "@/lib/program-look";
import type { ProgramBalance, PurchaseResult, RedeemResult, StaffMemberView } from "@/lib/types";
import { CounterAdjust } from "./counter-adjust";
import { CounterConfirm, customerName, freeName } from "./counter-confirm";
import { CounterDone } from "./counter-done";
import { type Latest, CounterScan } from "./counter-scan";
import { NavBalcao } from "./nav-balcao";
import { useStaff } from "./staff-context";

type Step =
  | { name: "scan" }
  | { name: "confirm"; member: StaffMemberView }
  | { name: "done"; member: StaffMemberView; title: string; line: string }
  | { name: "adjust"; member: StaffMemberView };

const stamps = (count: number, word: string) => `${count} ${word} stamp${count === 1 ? "" : "s"}`;

/** "8 of 10 stamps", or "1 ready, 2 of 10 on the next card". */
const situation = (program: ProgramBalance) =>
  program.ready > 0
    ? `${program.ready} ready, ${program.progress} of ${program.stampsRequired} on the next card`
    : `${program.progress} of ${program.stampsRequired} stamps`;

const messageOf = (error: unknown) =>
  error instanceof ApiError ? (error.retryable ? NO_ANSWER : error.message) : NO_ANSWER;

/**
 * The counter (spec §5.2 /staff/counter): Scan → Confirm → Done, and Fix the balance.
 * Every write goes through PendingOperation (WEB-05), so a repeated tap never counts twice.
 */
export function CounterApp() {
  const staff = useStaff();
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: "scan" });
  const [looking, setLooking] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [adjustSaved, setAdjustSaved] = useState(false);
  const [latest, setLatest] = useState<Latest[]>([]);
  const code = useRef<string | null>(null);
  const purchase = useRef(new PendingOperation());
  const redeem = useRef(new PendingOperation());
  const adjust = useRef(new PendingOperation());

  const remember = (who: string, what: string) =>
    setLatest((list) => [{ id: crypto.randomUUID(), who, what, at: time24(new Date()) }, ...list].slice(0, 5));

  const onCode = useCallback(
    async (scanned: string) => {
      setLooking(true);
      setNotFound(false);
      try {
        const member = await api<StaffMemberView>(`/api/staff/member?code=${encodeURIComponent(scanned)}`);
        code.current = scanned;
        setCounts(Object.fromEntries(member.programs.map((program) => [program.id, program.id === "coffee" ? 1 : 0])));
        setFailed(null);
        setStep({ name: "confirm", member });
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) setNotFound(true);
        else if (error instanceof ApiError && error.status === 401) router.replace("/staff/login" as Route);
        else setNotFound(true);
      } finally {
        setLooking(false);
      }
    },
    [router],
  );

  const confirm = async (member: StaffMemberView) => {
    const items = Object.fromEntries(Object.entries(counts).filter(([, value]) => value > 0));
    setBusy(true);
    setFailed(null);
    try {
      const result = await purchase.current.send<PurchaseResult>("/api/staff/purchase", { code: code.current, items });
      const updated = {
        ...member,
        programs: member.programs.map((p) => result.programs.find((c) => c.id === p.id) ?? p),
      };
      const total = Object.values(items).reduce((sum, value) => sum + value, 0);
      const name = customerName(member);
      const line = result.filled.length
        ? `${name} just filled a card. Redeem now or keep it for later.`
        : `${updated.programs
            .filter((p) => items[p.id])
            .map((p) => `${lookFor(p).word.charAt(0).toUpperCase()}${lookFor(p).word.slice(1)}: ${situation(p)}`)
            .join(". ")}.`;
      remember(name, `+${total} ${total === 1 ? lookFor(updated.programs.find((p) => items[p.id])!).word : "stamps"}`);
      setStep({ name: "done", member: updated, title: `+${total} stamp${total === 1 ? "" : "s"}`, line });
    } catch (error) {
      setFailed(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const doRedeem = async (member: StaffMemberView, program: ProgramBalance) => {
    setBusy(true);
    setFailed(null);
    try {
      const result = await redeem.current.send<RedeemResult>("/api/staff/redeem", {
        code: code.current,
        program: program.id,
      });
      const updated = { ...member, programs: result.programs };
      const left = result.program;
      const make =
        program.id === "coffee"
          ? "Make a regular coffee."
          : `Make a ${freeName(program.reward).replace(/^Free /, "")}.`;
      remember(customerName(member), freeName(program.reward));
      setStep({
        name: "done",
        member: updated,
        title: `${freeName(program.reward)}!`,
        line: `${make} ${stamps(Math.max(0, left.balance), lookFor(left).word)} left on the card.`,
      });
    } catch (error) {
      setFailed(messageOf(error));
      setStep({ name: "confirm", member });
    } finally {
      setBusy(false);
    }
  };

  const saveAdjust = async (member: StaffMemberView, program: string, delta: number, note: string) => {
    setBusy(true);
    setFailed(null);
    try {
      const result = await adjust.current.send<{ programs: ProgramBalance[] }>("/api/staff/adjust", {
        code: code.current,
        program,
        delta,
        note,
      });
      setAdjustSaved(true);
      remember(customerName(member), `Fix ${delta > 0 ? "+" : "−"}${Math.abs(delta)}`);
      setStep({ name: "adjust", member: { ...member, programs: result.programs } });
    } catch (error) {
      setFailed(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    code.current = null;
    setFailed(null);
    setStep({ name: "scan" });
  };

  if (step.name === "confirm") {
    return (
      <div className="tela">
        <CounterConfirm
          member={step.member}
          counts={counts}
          setCount={(program, value) => setCounts((current) => ({ ...current, [program]: value }))}
          busy={busy}
          failed={failed}
          onConfirm={() => void confirm(step.member)}
          onRedeem={(program) => void doRedeem(step.member, program)}
          onAdjust={() => (setAdjustSaved(false), setFailed(null), setStep({ name: "adjust", member: step.member }))}
          onBack={next}
        />
      </div>
    );
  }
  if (step.name === "done") {
    return (
      <div className="tela">
        <CounterDone
          title={step.title}
          line={step.line}
          ready={step.member.programs.filter((program) => program.ready > 0)}
          busy={busy}
          onRedeem={(program) => void doRedeem(step.member, program)}
          onNext={next}
        />
      </div>
    );
  }
  if (step.name === "adjust") {
    return (
      <div className="tela">
        <CounterAdjust
          key={adjustSaved ? "saved" : "editing"}
          member={step.member}
          isManager={staff.isManager}
          busy={busy}
          error={failed}
          saved={adjustSaved}
          onSave={(program, delta, note) => void saveAdjust(step.member, program, delta, note)}
          onBack={() => (setFailed(null), setStep({ name: "confirm", member: step.member }))}
        />
      </div>
    );
  }
  return (
    <div className="tela" style={{ background: "var(--ink)", color: "var(--surface)" }}>
      <CounterScan firstName={staff.firstName} looking={looking} notFound={notFound} latest={latest} onCode={onCode} />
      <NavBalcao active="scan" />
    </div>
  );
}
