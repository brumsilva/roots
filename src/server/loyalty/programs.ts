import "server-only";
import type { Program, ProgramColor, ProgramRule } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, pool, query, queryOne, withTransaction } from "../db";
import { logStaffAction } from "../operations/team-log";

/** Legacy clients (the old staff app and the PassEntry pass) only know coffee. */
export const DEFAULT_PROGRAM = "coffee";

type ProgramRow = {
  id: string;
  name: string;
  item_name: string;
  reward: string;
  stamps_required: number;
  color: ProgramColor;
};

const toProgram = (row: ProgramRow): Program => ({
  id: row.id,
  name: row.name,
  itemName: row.item_name,
  reward: row.reward,
  stampsRequired: row.stamps_required,
  color: row.color,
});

/** SQL for the goal a member's current card runs on (a pinned older rule, or the current one). */
export const effectiveGoalSql = (member: string, program: string) =>
  `COALESCE((SELECT v.stamps_required FROM member_programs mp JOIN program_versions v ON v.id = mp.version_id
              WHERE mp.member_id = ${member} AND mp.program_id = ${program}.id), ${program}.stamps_required)`;

export async function listActivePrograms(db: Db = pool()): Promise<Program[]> {
  const rows = await query<ProgramRow>(
    `SELECT id, name, item_name, reward, stamps_required, color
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

/** PainelFidelidade. */
export async function programRules(db: Db = pool()): Promise<ProgramRule[]> {
  return query<ProgramRule>(
    `SELECT p.id, p.name, p.item_name AS "itemName", p.reward, p.stamps_required AS "stampsRequired", p.color,
            p.avg_price_cents AS "avgPriceCents", p.reward_price_cents AS "rewardPriceCents",
            (SELECT COUNT(*) FROM (
               SELECT 1 FROM loyalty_events e JOIN members m ON m.id = e.member_id AND m.closed_at IS NULL
                WHERE e.program_id = p.id GROUP BY e.member_id HAVING SUM(e.stamps_delta) > 0) started)::int AS started,
            v.published_at AS "publishedAt", NULLIF(split_part(btrim(s.name), ' ', 1), '') AS "publishedBy"
       FROM loyalty_programs p
       LEFT JOIN LATERAL (SELECT * FROM program_versions WHERE program_id = p.id ORDER BY published_at DESC LIMIT 1) v ON true
       LEFT JOIN staff s ON s.id = v.published_by
      WHERE p.active
      ORDER BY p.position, p.id`,
    [],
    db,
  );
}

export type RuleInput = {
  name: string;
  reward: string;
  stampsRequired: number;
  color: ProgramColor;
  avgPriceCents: number | null;
  rewardPriceCents: number | null;
};

/**
 * Owner only (04-regras-e-api.md, Papéis). When the goal or reward changes, every card already
 * started is pinned to the rule it started on; it moves to the new rule at its next redemption.
 */
export async function publishProgramRule(programId: string, input: RuleInput, staffId: string): Promise<ProgramRule> {
  await withTransaction(async (tx) => {
    const current = await queryOne<{ stamps_required: number; reward: string }>(
      `SELECT stamps_required, reward FROM loyalty_programs WHERE id = $1 AND active FOR UPDATE`,
      [programId],
      tx,
    );
    if (!current) throw new DomainError("UNKNOWN_PROGRAM");
    const version = await queryOne<{ id: string }>(
      `SELECT id FROM program_versions WHERE program_id = $1 ORDER BY published_at DESC LIMIT 1`,
      [programId],
      tx,
    );
    const ruleChanged = current.stamps_required !== input.stampsRequired || current.reward !== input.reward;
    if (ruleChanged && version) {
      // Cards already pinned to an even older rule keep that pin.
      await query(
        `INSERT INTO member_programs (member_id, program_id, version_id)
         SELECT e.member_id, $1, $2
           FROM loyalty_events e JOIN members m ON m.id = e.member_id AND m.closed_at IS NULL
          WHERE e.program_id = $1
          GROUP BY e.member_id
         HAVING SUM(e.stamps_delta) > 0
         ON CONFLICT (member_id, program_id) DO NOTHING`,
        [programId, version.id],
        tx,
      );
    }
    await query(
      `INSERT INTO program_versions (program_id, name, reward, stamps_required, color, avg_price_cents, reward_price_cents, published_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        programId,
        input.name,
        input.reward,
        input.stampsRequired,
        input.color,
        input.avgPriceCents,
        input.rewardPriceCents,
        staffId,
      ],
      tx,
    );
    await query(
      `UPDATE loyalty_programs
          SET name = $2, reward = $3, stamps_required = $4, color = $5, avg_price_cents = $6, reward_price_cents = $7
        WHERE id = $1`,
      [
        programId,
        input.name,
        input.reward,
        input.stampsRequired,
        input.color,
        input.avgPriceCents,
        input.rewardPriceCents,
      ],
      tx,
    );
    await logStaffAction(
      {
        staffId,
        area: "loyalty",
        action: `Published ${input.name}: ${input.stampsRequired} stamps for ${input.reward}`,
        detail: ruleChanged ? "Cards already started finish with the old rule." : null,
      },
      tx,
    );
  });
  const rules = await programRules();
  return rules.find((rule) => rule.id === programId)!;
}
