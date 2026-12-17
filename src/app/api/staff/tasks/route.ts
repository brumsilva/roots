import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { newTaskSchema, taskCheckSchema } from "@/lib/schemas";
import { MANAGERS, STAFF_ROLES } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { createTask, handoverNotes, setTaskDone, tasksForToday } from "@/server/operations/tasks";
import { requireStaff } from "@/server/session";

/** BalcaoTarefas: today's tasks for whoever is signed in, and the handover notes. */
export const GET = handle(async () => {
  await connection();
  const staff = await requireStaff(STAFF_ROLES);
  const [tasks, notes] = await Promise.all([tasksForToday(staff.id), handoverNotes()]);
  return json({ tasks, notes });
});

/** Tick or untick for today. Any role. */
export const PATCH = handle(async (request: NextRequest) => {
  const staff = await requireStaff(STAFF_ROLES);
  const body = await parseBody(request, taskCheckSchema);
  return json(await setTaskDone({ taskId: body.id, done: body.done, staffId: staff.id }));
});

/** PtTask: owners and managers add tasks and notes. */
export const POST = handle(async (request: NextRequest) => {
  const staff = await requireStaff(MANAGERS);
  const body = await parseBody(request, newTaskSchema);
  return json(await createTask(body, staff.id), { status: 201 });
});
