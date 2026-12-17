import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CounterTasks } from "@/components/staff/counter-tasks";
import { clock } from "@/lib/format";
import { onShiftToday } from "@/server/operations/shifts";
import { handoverNotes, tasksForToday } from "@/server/operations/tasks";
import { requireStaffPage } from "@/server/session";

export const metadata: Metadata = { title: "Your shift", robots: { index: false } };

const weekday = (date: Date) =>
  new Intl.DateTimeFormat("en-IE", { weekday: "long", timeZone: "Europe/Dublin" }).format(date);

async function Tasks() {
  await connection();
  const staff = await requireStaffPage();
  const [tasks, notes, shifts] = await Promise.all([tasksForToday(staff.id), handoverNotes(), onShiftToday()]);
  const first = staff.name?.trim().split(/\s+/)[0] ?? "Team";
  const mine = shifts.find((shift) => shift.staffId === staff.id);
  const line = `${first}, ${weekday(new Date())}${mine ? `, ${clock(mine.startsAt)} to ${clock(mine.endsAt)}` : ""}`;
  return <CounterTasks line={line} tasks={tasks} notes={notes} />;
}

/** BalcaoTarefas. */
export default function TasksPage() {
  return (
    <Suspense fallback={<div className="tela" aria-busy="true" />}>
      <Tasks />
    </Suspense>
  );
}
