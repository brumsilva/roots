import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ActivityLog, NewTask } from "@/components/staff/activity-screen";
import { PanelHeader } from "@/components/staff/panel-header";
import { clock, dublinDay, shortDate, whenShort } from "@/lib/format";
import { activeStaff } from "@/server/operations/shifts";
import { type ShiftTask, allTasks } from "@/server/operations/tasks";
import { activityLog } from "@/server/operations/team-log";
import { requireManagerPage } from "@/server/session";

export const metadata: Metadata = { title: "Activity", robots: { index: false } };

const AVATAR = ["var(--terracotta)", "var(--berry-soft)", "var(--peach)", "var(--blush)"];
const REPEAT: Record<ShiftTask["repeat"], string> = {
  once: "Today",
  opening: "Every opening",
  closing: "Every closing",
  weekly: "Every week",
};

function initials(name: string | null) {
  if (!name) return "All";
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function TaskCard({ task, colour, when, late }: { task: ShiftTask; colour: string; when: string; late?: boolean }) {
  return (
    <article className="card" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
      <h4 className="st">{task.title}</h4>
      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
        <span
          className="av"
          style={{ width: "32px", height: "32px", fontSize: "12px", background: colour }}
          aria-label={task.assignee ?? "Anyone on shift"}
        >
          {initials(task.doneBy ?? task.assignee)}
        </span>
        <span className="sm" style={{ color: late ? "var(--error)" : "var(--ink-muted)" }}>
          {when}
        </span>
      </div>
    </article>
  );
}

async function Activity() {
  await connection();
  await requireManagerPage();
  const now = new Date();
  const [tasks, log, people] = await Promise.all([allTasks(), activityLog({ limit: 200 }), activeStaff()]);
  const colours = new Map<string, string>();
  const colourOf = (name: string | null) => {
    const key = name ?? "";
    if (!colours.has(key)) colours.set(key, AVATAR[colours.size % AVATAR.length]!);
    return colours.get(key)!;
  };
  const jobs = tasks.filter((t) => t.kind === "task");
  const todo = jobs.filter((t) => !t.done);
  const done = jobs.filter((t) => t.done);
  const isLate = (t: ShiftTask) => t.repeat === "once" && !!t.dueAt && Date.parse(t.dueAt) < now.getTime();
  const whenOf = (t: ShiftTask) => {
    if (isLate(t)) {
      const day = whenShort(t.dueAt!, now);
      return `Late since ${/am|pm/.test(day) ? clock(t.dueAt!) : day}`;
    }
    if (t.dueAt)
      return dublinDay(new Date(t.dueAt)) === dublinDay(now) ? `Today, ${clock(t.dueAt)}` : shortDate(t.dueAt);
    return `${REPEAT[t.repeat]}${t.assignee ? `, ${t.assignee}` : ", anyone"}`;
  };
  const today = dublinDay(now);
  const entries = log.map((entry) => ({
    ...entry,
    time: dublinDay(new Date(entry.at)) === today ? clock(entry.at) : shortDate(entry.at),
  }));

  return (
    <>
      <PanelHeader
        field="var(--blush)"
        title="Activity"
        line="What’s left to do and what’s been done, with names and times."
        actions={<NewTask people={people.map((p) => ({ id: p.id, who: p.who }))} />}
        mascot={{ name: "walk", width: 199, height: 176, color: "var(--berry-print)" }}
      />
      <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
        <h2 className="tt">Tasks</h2>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))",
            gap: "20px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", minWidth: "0" }}>
            <h3 className="st">To do</h3>
            {todo.length ? (
              [...todo]
                .sort((a, b) => Number(isLate(b)) - Number(isLate(a)))
                .map((t) => (
                  <TaskCard key={t.id} task={t} colour={colourOf(t.assignee)} when={whenOf(t)} late={isLate(t)} />
                ))
            ) : (
              <p className="sm mu">Nothing left to do.</p>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px", minWidth: "0" }}>
            <h3 className="st">Done today</h3>
            {done.length ? (
              done.map((t) => (
                <TaskCard key={t.id} task={t} colour={colourOf(t.doneBy)} when={`Done by ${t.doneBy ?? "the team"}`} />
              ))
            ) : (
              <p className="sm mu">Nothing ticked off yet today.</p>
            )}
          </div>
        </div>
      </section>
      <ActivityLog entries={entries} />
    </>
  );
}

/** PainelAtividades with PtTask. */
export default function ActivityPage() {
  return (
    <Suspense fallback={null}>
      <Activity />
    </Suspense>
  );
}
