import type { Program, ProgramBalance } from "./types";

/**
 * INV-03. Extra stamps roll over to the next card; a negative balance shows as empty.
 */
export function cardState(balance: number, stampsRequired: number) {
  const safe = Math.max(0, balance);
  return {
    ready: Math.floor(safe / stampsRequired),
    progress: safe % stampsRequired,
  };
}

export function toProgramBalance(program: Program, balance: number, redeemed: number): ProgramBalance {
  return { ...program, balance, redeemed, ...cardState(balance, program.stampsRequired) };
}

/** True when going from `before` to `after` completes at least one card. */
export function cardFilled(before: number, after: number, stampsRequired: number) {
  return cardState(after, stampsRequired).ready > cardState(before, stampsRequired).ready;
}
