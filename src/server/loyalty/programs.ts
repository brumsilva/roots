import "server-only";
import type { Program } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, pool, query } from "../db";

/** Legacy clients (the old staff app and the PassEntry pass) only know coffee. */
export const DEFAULT_PROGRAM = "coffee";

type ProgramRow = {
  id: string;
  name: string;
  item_name: string;
  reward: string;
  stamps_required: number;
};

const toProgram = (row: ProgramRow): Program => ({
  id: row.id,
  name: row.name,
  itemName: row.item_name,
  reward: row.reward,
  stampsRequired: row.stamps_required,
});

export async function listActivePrograms(db: Db = pool()): Promise<Program[]> {
  const rows = await query<ProgramRow>(
    `SELECT id, name, item_name, reward, stamps_required
       FROM loyalty_programs
      WHERE active
      ORDER BY position, id`,
    [],
    db,
  );
  return rows.map(toProgram);
}

export function requireProgram(programs: Program[], id: string): Program {
  const program = programs.find((candidate) => candidate.id === id);
  if (!program) throw new DomainError("UNKNOWN_PROGRAM");
  return program;
}
