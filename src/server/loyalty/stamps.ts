import "server-only";
import { cardFilled, toProgramBalance } from "@/lib/card-math";
import type { AdjustResult, ProgramBalance, ProgramChange, PurchaseResult, RedeemResult } from "@/lib/types";
import { DomainError } from "../api-errors";
import { query, queryOne, withTransaction } from "../db";
import { logStaffAction } from "../operations/team-log";
import {
  type MemberRow,
  type RawBalance,
  effectiveProgram,
  lockMemberByCode,
  programBalances,
  rawBalances,
} from "./members";
import { DEFAULT_PROGRAM, listActivePrograms, requireProgram } from "./programs";
import { bonusItemsFor, stampOfferNow } from "./promotions";
import { type NewEvent, writeStampEvents } from "./record-events";

export const MAX_ITEMS_PER_SALE = 20;

type Actor = { staffId: string; idempotencyKey?: string };

/** What the effects (Wallet, push) need after a write. */
export type StampOutcome<Result> = {
  result: Result;
  member: MemberRow;
  replayed: boolean;
  programs: ProgramBalance[];
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** Accepts `items` or the legacy `quantity`, which means coffee. Zero quantities are ignored. */
export function normaliseItems(input: { items?: Record<string, number>; quantity?: number }) {
  const source = input.items ?? { [DEFAULT_PROGRAM]: input.quantity ?? 0 };
  const items = Object.entries(source).filter(([, quantity]) => quantity > 0);
  const total = sum(items.map(([, quantity]) => quantity));
  if (total < 1) throw new DomainError("NOTHING_TO_ADD");
  if (total > MAX_ITEMS_PER_SALE) throw new DomainError("TOO_MANY_ITEMS");
  return items;
}

/** INV-06: one `purchase` event per program sold, all in one transaction. */
export async function recordPurchase(
  input: { code: string; items?: Record<string, number>; quantity?: number } & Actor,
): Promise<StampOutcome<PurchaseResult>> {
  const items = normaliseItems(input);

  return withTransaction(async (tx) => {
    const programs = await listActivePrograms(tx);
    const sold = items.map(([programId, quantity]) => ({
      program: requireProgram(programs, programId),
      quantity,
    }));
    const member = await lockMemberByCode(tx, input.code);
    // Double stamps are worked out here, at the time of the sale (04-regras-e-api.md).
    // One transaction client runs one query at a time, so this stays a plain loop.
    const events: NewEvent[] = [];
    for (const { program, quantity } of sold) {
      const offer = await stampOfferNow(tx, program.id);
      const bonusItems = offer ? await bonusItemsFor(tx, offer, member.id, quantity) : 0;
      events.push({
        programId: program.id,
        eventType: "purchase",
        delta: quantity + bonusItems * ((offer?.multiplier ?? 1) - 1),
        items: quantity,
        promotionId: bonusItems > 0 ? offer!.id : null,
        note: `${quantity} × ${program.itemName} from the counter${bonusItems > 0 ? `, ${offer!.title}` : ""}`,
      });
    }

    const { replayed, deltas } = await writeStampEvents(tx, member, events, {
      staffId: input.staffId,
      idempotencyKey: input.idempotencyKey,
    });

    const after = (await rawBalances([member.id], tx)).get(member.id);
    const balances = programBalances(programs, after);
    // For a replay, describe the original sale against today's balance, so the counter shows the same "Done".
    const changes: ProgramChange[] = balances.map((balance) => {
      const added = deltas.get(balance.id) ?? 0;
      return { ...balance, added, previousBalance: balance.balance - added };
    });
    const filled = changes
      .filter((change) => change.added > 0 && cardFilled(change.previousBalance, change.balance, change.stampsRequired))
      .map((change) => change.id);

    const coffee = changes.find((change) => change.id === DEFAULT_PROGRAM);
    const result: PurchaseResult = {
      programs: changes,
      filled,
      balance: coffee?.balance ?? 0,
      rewardStamps: coffee?.stampsRequired ?? 10,
      awarded: coffee?.added ?? 0,
      rewardReady: (coffee?.ready ?? 0) > 0,
      rewardUnlocked: filled.includes(DEFAULT_PROGRAM),
    };
    return { result, member, replayed, programs: balances };
  });
}

/** INV-04 and INV-05: a redemption needs a full card and takes exactly one card's worth. */
export async function recordRedemption(
  input: { code: string; program?: string } & Actor,
): Promise<StampOutcome<RedeemResult>> {
  return withTransaction(async (tx) => {
    const programs = await listActivePrograms(tx);
    const current = requireProgram(programs, input.program ?? DEFAULT_PROGRAM);
    const member = await lockMemberByCode(tx, input.code);
    // A card started under an older rule finishes with it (program_versions).
    const program = effectiveProgram(current, (await rawBalances([member.id], tx)).get(member.id)?.get(current.id));

    const { replayed } = await writeStampEvents(
      tx,
      member,
      [
        {
          programId: program.id,
          eventType: "redemption",
          delta: -program.stampsRequired,
          note: `Redeemed: ${program.reward}`,
        },
      ],
      {
        staffId: input.staffId,
        idempotencyKey: input.idempotencyKey,
        validate: (balances) => {
          if ((balances.get(program.id)?.balance ?? 0) < program.stampsRequired) {
            throw new DomainError("REWARD_NOT_AVAILABLE");
          }
        },
      },
    );

    // The next card follows the current rule.
    if (!replayed) {
      await query(`DELETE FROM member_programs WHERE member_id = $1 AND program_id = $2`, [member.id, program.id], tx);
    }

    const balances = programBalances(programs, (await rawBalances([member.id], tx)).get(member.id));
    const after = balances.find((balance) => balance.id === program.id) ?? toProgramBalance(current, 0, 0);
    const result: RedeemResult = {
      programs: balances,
      program: after,
      balance: after.balance,
      rewardStamps: after.stampsRequired,
      message: `Reward given: ${program.reward}.`,
    };
    return { result, member, replayed, programs: balances };
  });
}

/** A correction is always a new `adjustment` event with a reason (INV-01, INV-04). */
export async function recordAdjustment(
  input: { code: string; program?: string; delta: number; note: string } & Actor,
): Promise<StampOutcome<AdjustResult>> {
  return withTransaction(async (tx) => {
    const programs = await listActivePrograms(tx);
    const program = requireProgram(programs, input.program ?? DEFAULT_PROGRAM);
    const member = await lockMemberByCode(tx, input.code);

    const { replayed } = await writeStampEvents(
      tx,
      member,
      [{ programId: program.id, eventType: "adjustment", delta: input.delta, note: input.note }],
      {
        staffId: input.staffId,
        idempotencyKey: input.idempotencyKey,
        validate: (balances: Map<string, RawBalance>) => {
          if ((balances.get(program.id)?.balance ?? 0) + input.delta < 0) {
            throw new DomainError("NEGATIVE_BALANCE");
          }
        },
      },
    );

    if (!replayed) {
      const who = await queryOne<{ name: string }>(
        `SELECT a.first_name || ' ' || left(a.last_name, 1) || '.' AS name
           FROM members m JOIN customer_accounts a ON a.id = m.account_id WHERE m.id = $1`,
        [member.id],
        tx,
      );
      const signed = input.delta > 0 ? `+${input.delta}` : `−${Math.abs(input.delta)}`;
      await logStaffAction(
        {
          staffId: input.staffId,
          area: "stamps",
          action: `Fixed ${who?.name ?? "a card"}: ${program.name} ${signed}`,
          detail: input.note,
        },
        tx,
      );
    }

    const balances = programBalances(programs, (await rawBalances([member.id], tx)).get(member.id));
    const current = balances.find((balance) => balance.id === program.id) ?? toProgramBalance(program, 0, 0);
    const result: AdjustResult = {
      programs: balances,
      balance: current.balance,
      rewardStamps: current.stampsRequired,
    };
    return { result, member, replayed, programs: balances };
  });
}
