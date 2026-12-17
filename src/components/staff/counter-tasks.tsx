"use client";

import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Mark, Wordmark } from "@/components/brand/mark";
import { PageHeader } from "@/components/customer/page-header";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import { clock } from "@/lib/format";
import type { HandoverNote, ShiftTask } from "@/server/operations/tasks";
import { NavBalcao } from "./nav-balcao";

const REPEAT_LINE: Record<ShiftTask["repeat"], string> = {
  once: "",
  opening: "At opening",
  closing: "Before closing",
  weekly: "Every week",
};

function subline(task: ShiftTask): string {
  if (task.detail) return task.detail;
  if (task.link === "stock") return "Opens the stock count";
  if (task.dueAt) return `Before ${clock(task.dueAt)}`;
  return REPEAT_LINE[task.repeat];
}

/** design-handoff/source/BalcaoTarefas: today's list, a progress bar the mascot walks along, and notes. */
export function CounterTasks({ line, tasks, notes }: { line: string; tasks: ShiftTask[]; notes: HandoverNote[] }) {
  const router = useRouter();
  const [list, setList] = useState(tasks);
  const [error, setError] = useState<string | null>(null);
  const done = list.filter((task) => task.done).length;
  const pct = list.length ? Math.round((done / list.length) * 100) : 0;

  const toggle = async (task: ShiftTask) => {
    const next = !task.done;
    setError(null);
    setList((items) => items.map((item) => (item.id === task.id ? { ...item, done: next } : item)));
    try {
      const saved = await api<ShiftTask>("/api/staff/tasks", { method: "PATCH", body: { id: task.id, done: next } });
      setList((items) => items.map((item) => (item.id === saved.id ? saved : item)));
      if (next && task.link === "stock") router.push("/staff/counter/stock" as Route);
    } catch (failure) {
      setList((items) => items.map((item) => (item.id === task.id ? { ...item, done: task.done } : item)));
      setError(failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER);
    }
  };

  return (
    <div className="tela">
      <div className="rola">
        <PageHeader
          field="var(--blush)"
          label={<Wordmark style={{ paddingTop: "2px" }} />}
          mascot={{ name: "garcom", width: 128, height: 104, color: "var(--berry-print)" }}
          height={104}
          title="Your shift"
          line={line}
        />
        {list.length ? (
          <div>
            <p className="st" aria-live="polite">
              {done} of {list.length} done
            </p>
            <div style={{ position: "relative", margin: "46px 0 0" }}>
              <span
                style={{
                  position: "absolute",
                  left: `${pct}%`,
                  bottom: "8px",
                  transform: `translateX(-${pct}%)`,
                  lineHeight: "0",
                  transition: "left .5s cubic-bezier(.2,1.2,.4,1)",
                }}
              >
                <Mark name="walk" width={52} height={46} color="var(--berry-print)" />
              </span>
              <div className="med" style={{ height: "12px" }}>
                <div
                  style={{
                    width: `${pct}%`,
                    height: "100%",
                    background: "var(--terracotta)",
                    borderRadius: "999px",
                    transition: "width .5s cubic-bezier(.2,1.2,.4,1)",
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
          <p className="p">Nothing on the list for you today. Ask the manager on shift if you’re free.</p>
        )}
        {error ? (
          <p className="aviso sm" role="alert">
            {error}
          </p>
        ) : null}
        {list.length ? (
          <div>
            {list.map((task) => (
              <label key={task.id} className="li" style={{ cursor: "pointer" }}>
                <input className="ck" type="checkbox" checked={task.done} onChange={() => void toggle(task)} />
                <span style={{ flex: "1" }}>
                  <span className="st" style={{ display: "block" }}>
                    {task.title}
                  </span>
                  {subline(task) ? (
                    <span className="sm mu" style={{ display: "block" }}>
                      {subline(task)}
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
        ) : null}
        {notes.map((note) => (
          <section key={note.id} className="aviso">
            <h2 className="st">Note from {note.from}</h2>
            <p className="p">{note.detail ? `${note.title} ${note.detail}` : note.title}</p>
          </section>
        ))}
      </div>
      <NavBalcao active="tasks" />
    </div>
  );
}
