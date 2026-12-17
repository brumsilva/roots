import { connection } from "next/server";
import type { NextRequest } from "next/server";
import { taskCheckSchema } from "@/lib/schemas";
import { STAFF_ROLES } from "@/lib/types";
import { handle, json, parseBody } from "@/server/http";
import { handoverNotes, setTaskDone, tasksForToday } from "@/server/operations/tasks";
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
