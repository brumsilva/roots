import "server-only";
import { randomBytes } from "node:crypto";
import { toProgramBalance } from "@/lib/card-math";
import type { Member, Program, ProgramBalance } from "@/lib/types";
import { DomainError } from "../api-errors";
import { type Db, type Tx, pool, query, queryOne } from "../db";
import { DEFAULT_PROGRAM, listActivePrograms } from "./programs";

export type MemberRow = {
  id: string;
  member_code: string;
  account_id: string | null;
  created_at: string;
  location_opt_in: boolean;
  card_push_opt_in: boolean;
  marketing_opt_in: boolean;
};

export const MEMBER_COLUMNS =
  "m.id, m.member_code, m.account_id, m.created_at, m.location_opt_in, m.marketing_opt_in, m.card_push_opt_in";

/** SEC-06: 24 random bytes in base64url. Unpredictable, and also the Apple pass token. */
export const newMemberCode = () => randomBytes(24).toString("base64url");

/** `pinned` is set when the card was started under an older rule (program_versions). */
export type RawBalance = { balance: number; redeemed: number; pinned?: { stampsRequired: number; reward: string } };
/** memberId → programId → raw sums from the ledger. */
export type RawBalances = Map<string, Map<string, RawBalance>>;

/** INV-02, the canonical query of §2.3: the balance is always the ledger sum. */
export async function rawBalances(memberIds: string[], db: Db = pool()): Promise<RawBalances> {
  const result: RawBalances = new Map(memberIds.map((id) => [id, new Map()]));
  if (memberIds.length === 0) return result;
  const rows = await query<{
    member_id: string;
    program_id: string;
    balance: number;
    redeemed: number;
    pinned_goal: number | null;
    pinned_reward: string | null;
  }>(
    `SELECT e.member_id, e.program_id,
            COALESCE(SUM(e.stamps_delta), 0)::int AS balance,
            COUNT(*) FILTER (WHERE e.event_type = 'redemption')::int AS redeemed,
            pin.stamps_required AS pinned_goal, pin.reward AS pinned_reward
       FROM loyalty_events e
       LEFT JOIN LATERAL (
         SELECT v.stamps_required, v.reward
           FROM member_programs mp JOIN program_versions v ON v.id = mp.version_id
          WHERE mp.member_id = e.member_id AND mp.program_id = e.program_id
       ) pin ON true
      WHERE e.member_id = ANY($1::uuid[])
      GROUP BY e.member_id, e.program_id, pin.stamps_required, pin.reward`,
    [memberIds],
    db,
  );
  for (const row of rows) {
    result.get(row.member_id)?.set(row.program_id, {
      balance: row.balance,
      redeemed: row.redeemed,
      ...(row.pinned_goal !== null && { pinned: { stampsRequired: row.pinned_goal, reward: row.pinned_reward ?? "" } }),
    });
  }
  return result;
}

/** The rule this member's current card runs on: the pinned older version, or the current one. */
export function effectiveProgram(program: Program, sums: RawBalance | undefined): Program {
  return sums?.pinned
    ? { ...program, stampsRequired: sums.pinned.stampsRequired, reward: sums.pinned.reward }
    : program;
}

/** Active programs in order, with zero for programs the member never used. */
export function programBalances(programs: Program[], raw: Map<string, RawBalance> | undefined): ProgramBalance[] {
  return programs.map((program) => {
    const sums = raw?.get(program.id);
    return toProgramBalance(effectiveProgram(program, sums), sums?.balance ?? 0, sums?.redeemed ?? 0);
  });
}

export function toMember(row: MemberRow, programs: ProgramBalance[]): Member {
  const coffee = programs.find((program) => program.id === DEFAULT_PROGRAM);
  return {
    id: row.id,
    member_code: row.member_code,
    created_at: row.created_at,
    location_opt_in: row.location_opt_in,
    card_push_opt_in: row.card_push_opt_in,
    marketing_opt_in: row.marketing_opt_in,
    balance: coffee?.balance ?? 0,
    rewardStamps: coffee?.stampsRequired ?? 10,
    programs,
  };
}

export async function buildMembers(rows: MemberRow[], db: Db = pool()): Promise<Member[]> {
  const [programs, raw] = await Promise.all([
    listActivePrograms(db),
    rawBalances(
      rows.map((row) => row.id),
      db,
    ),
  ]);
  return rows.map((row) => toMember(row, programBalances(programs, raw.get(row.id))));
}

export async function buildMember(row: MemberRow, db: Db = pool()): Promise<Member> {
  const [member] = await buildMembers([row], db);
  if (!member) throw new Error("buildMembers returned nothing");
  return member;
}

/** Every card read filters closed cards (§2.3). */
export async function findOpenMemberByCode(code: string, db: Db = pool()) {
  return queryOne<MemberRow>(
    `SELECT ${MEMBER_COLUMNS} FROM members m WHERE m.member_code = $1 AND m.closed_at IS NULL`,
    [code],
    db,
  );
}

export async function findOpenMemberByAccount(accountId: string, db: Db = pool()) {
  return queryOne<MemberRow>(
    `SELECT ${MEMBER_COLUMNS} FROM members m WHERE m.account_id = $1 AND m.closed_at IS NULL`,
    [accountId],
    db,
  );
}

/** INV-08: every stamp write locks the card row first, so concurrent writes serialise. */
export async function lockMemberByCode(tx: Tx, code: string): Promise<MemberRow> {
  const row = await queryOne<MemberRow>(
    `SELECT ${MEMBER_COLUMNS} FROM members m
      WHERE m.member_code = $1 AND m.closed_at IS NULL
      FOR UPDATE`,
    [code],
    tx,
  );
  if (!row) throw new DomainError("MEMBER_NOT_FOUND");
  return row;
}
