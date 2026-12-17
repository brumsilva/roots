import "server-only";
import { DomainError } from "../api-errors";
import { type Db, pool, query, queryOne, withTransaction } from "../db";
import { env } from "../env";
import { logStaffAction } from "./team-log";

// Shift tasks and handover notes (BalcaoTarefas, PainelAtividades, PtTask).
// A repeating task is done once per café day; ticking and un-ticking add rows to task_checks.

export type TaskRepeat = "once" | "opening" | "closing" | "weekly";

export type ShiftTask = {
  id: string;
  title: string;
  detail: string;
  repeat: TaskRepeat;
  dueAt: string | null;
  link: "stock" | null;
  assignee: string | null;
  done: boolean;
  doneBy: string | null;
};

export type HandoverNote = { id: string; title: string; detail: string; from: string; at: string };

const TODAY = `(now() AT TIME ZONE $1)::date`;

/**
 * Today's list for one person: tasks for anyone or for them. A one-off task stays until it is
 * done, then disappears the next day. A weekly task shows on the weekday of its due date.
 */
export async function tasksForToday(staffId: string, db: Db = pool()): Promise<ShiftTask[]> {
  const { CAFE_TIME_ZONE: tz } = env();
  return query<ShiftTask>(
    `WITH latest AS (
       SELECT DISTINCT ON (c.task_id, c.day) c.task_id, c.day, c.done, c.staff_id
         FROM task_checks c
        ORDER BY c.task_id, c.day, c.created_at DESC
     )
     SELECT t.id, t.title, t.detail, t.repeat, t.due_at AS "dueAt", t.link,
            split_part(btrim(a.name), ' ', 1) AS assignee,
            COALESCE(today.done, false) AS done,
            CASE WHEN today.done THEN split_part(btrim(d.name), ' ', 1) END AS "doneBy"
       FROM tasks t
       LEFT JOIN staff a ON a.id = t.assignee_id
       LEFT JOIN latest today ON today.task_id = t.id AND today.day = ${TODAY}
       LEFT JOIN staff d ON d.id = today.staff_id
      WHERE t.kind = 'task' AND t.archived_at IS NULL
        AND (t.assignee_id IS NULL OR t.assignee_id = $2)
        AND CASE t.repeat
              WHEN 'once' THEN NOT EXISTS (
                SELECT 1 FROM latest l WHERE l.task_id = t.id AND l.done AND l.day < ${TODAY})
                AND (t.due_at IS NULL OR (t.due_at AT TIME ZONE $1)::date <= ${TODAY} + 1)
              WHEN 'weekly' THEN t.due_at IS NULL
                OR extract(isodow FROM t.due_at AT TIME ZONE $1) = extract(isodow FROM now() AT TIME ZONE $1)
              ELSE true
            END
      ORDER BY CASE t.repeat WHEN 'opening' THEN 0 WHEN 'once' THEN 1 WHEN 'weekly' THEN 2 ELSE 3 END,
               t.due_at NULLS LAST, t.created_at`,
    [tz, staffId],
    db,
  );
}

/** Notes from the last two café days, newest first (the "Note from Júlia" box). */
export async function handoverNotes(db: Db = pool()): Promise<HandoverNote[]> {
  const { CAFE_TIME_ZONE: tz } = env();
  return query<HandoverNote>(
    `SELECT t.id, t.title, t.detail, t.created_at AS at,
            COALESCE(NULLIF(split_part(btrim(s.name), ' ', 1), ''), 'the team') AS "from"
       FROM tasks t JOIN staff s ON s.id = t.created_by
      WHERE t.kind = 'note' AND t.archived_at IS NULL
        AND (t.created_at AT TIME ZONE $1)::date >= ${TODAY} - 1
      ORDER BY t.created_at DESC
      LIMIT 3`,
    [tz],
    db,
  );
}

/** Tick or un-tick for today. Only tasks the person can see. */
export async function setTaskDone(input: { taskId: string; done: boolean; staffId: string }): Promise<ShiftTask> {
  const { CAFE_TIME_ZONE: tz } = env();
  return withTransaction(async (tx) => {
    const task = await queryOne<{ title: string }>(
      `SELECT title FROM tasks
        WHERE id = $1 AND kind = 'task' AND archived_at IS NULL AND (assignee_id IS NULL OR assignee_id = $2)`,
      [input.taskId, input.staffId],
      tx,
    );
    if (!task) throw new DomainError("TASK_NOT_FOUND");
    await query(
      `INSERT INTO task_checks (task_id, day, done, staff_id) VALUES ($1, (now() AT TIME ZONE $4)::date, $2, $3)`,
      [input.taskId, input.done, input.staffId, tz],
      tx,
    );
    await logStaffAction(
      {
        staffId: input.staffId,
        area: "tasks",
        action: input.done ? `Ticked off “${task.title}”` : `Unticked “${task.title}”`,
      },
      tx,
    );
    const updated = (await tasksForToday(input.staffId, tx)).find((t) => t.id === input.taskId);
    if (!updated) throw new DomainError("TASK_NOT_FOUND");
    return updated;
  });
}

export type NewTask = {
  kind: "task" | "note";
  title: string;
  detail?: string;
  repeat?: TaskRepeat;
  dueAt?: string | null;
  assigneeId?: string | null;
  link?: "stock" | null;
};

/** PtTask (managers). */
export async function createTask(input: NewTask, staffId: string): Promise<{ id: string }> {
  return withTransaction(async (tx) => {
    if (input.assigneeId) {
      const assignee = await queryOne(`SELECT 1 FROM staff WHERE id = $1 AND active`, [input.assigneeId], tx);
      if (!assignee) throw new DomainError("STAFF_NOT_FOUND");
    }
    const row = await queryOne<{ id: string }>(
      `INSERT INTO tasks (kind, title, detail, repeat, due_at, assignee_id, link, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        input.kind,
        input.title,
        input.detail ?? "",
        input.kind === "note" ? "once" : (input.repeat ?? "once"),
        input.dueAt ?? null,
        input.assigneeId ?? null,
        input.link ?? null,
        staffId,
      ],
      tx,
    );
    if (!row) throw new Error("task insert returned nothing");
    await logStaffAction(
      {
        staffId,
        area: "tasks",
        action: input.kind === "note" ? `Left a note: “${input.title}”` : `Added the task “${input.title}”`,
      },
      tx,
    );
    return row;
  });
}

/** Removes a task or note from every list. Its history stays. */
export async function archiveTask(taskId: string, staffId: string): Promise<void> {
  await withTransaction(async (tx) => {
    const row = await queryOne<{ title: string }>(
      `UPDATE tasks SET archived_at = now() WHERE id = $1 AND archived_at IS NULL RETURNING title`,
      [taskId],
      tx,
    );
    if (!row) throw new DomainError("TASK_NOT_FOUND");
    await logStaffAction({ staffId, area: "tasks", action: `Removed “${row.title}”` }, tx);
  });
}

/** PainelAtividades: everything active, with today's state. */
export async function allTasks(db: Db = pool()) {
  const { CAFE_TIME_ZONE: tz } = env();
  return query<ShiftTask & { kind: "task" | "note"; createdBy: string }>(
    `WITH latest AS (
       SELECT DISTINCT ON (c.task_id, c.day) c.task_id, c.day, c.done, c.staff_id
         FROM task_checks c ORDER BY c.task_id, c.day, c.created_at DESC
     )
     SELECT t.id, t.kind, t.title, t.detail, t.repeat, t.due_at AS "dueAt", t.link,
            split_part(btrim(a.name), ' ', 1) AS assignee,
            COALESCE(today.done, false) AS done,
            CASE WHEN today.done THEN split_part(btrim(d.name), ' ', 1) END AS "doneBy",
            COALESCE(NULLIF(split_part(btrim(c.name), ' ', 1), ''), 'Team') AS "createdBy"
       FROM tasks t
       JOIN staff c ON c.id = t.created_by
       LEFT JOIN staff a ON a.id = t.assignee_id
       LEFT JOIN latest today ON today.task_id = t.id AND today.day = ${TODAY}
       LEFT JOIN staff d ON d.id = today.staff_id
      WHERE t.archived_at IS NULL
      ORDER BY t.kind DESC, t.created_at DESC
      LIMIT 200`,
    [tz],
    db,
  );
}
