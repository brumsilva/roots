import { cardFilled } from "@/lib/card-math";
import type { ProgramChange } from "@/lib/types";

// Lock-screen copy from design-handoff/source/LockPush. Pure, so it can be tested.

/** "1 regular coffee, free" → "coffee"; "1 small açaí, free" → "açaí". */
export function rewardWord(reward: string): string {
  const words = reward
    .replace(/,\s*free$/i, "")
    .trim()
    .split(/\s+/);
  return words.at(-1) ?? reward;
}

export const stampWord = (count: number) => (count === 1 ? "stamp" : "stamps");

export function stampPushCopy(changes: ProgramChange[]): { title: string; body: string } {
  const filled = changes.find((change) => cardFilled(change.previousBalance, change.balance, change.stampsRequired));
  if (filled) {
    return {
      title: `Your free ${rewardWord(filled.reward)} is ready`,
      body: "You filled your card. Show your QR at the counter.",
    };
  }
  const [first, ...rest] = changes;
  if (!first) return { title: "New Roots stamp!", body: "Tap to see your progress." };
  const describe = (change: ProgramChange) => `${change.progress} ${stampWord(change.progress)}`;
  const lead =
    first.id === "coffee" && rest.length === 0
      ? `Your card now has ${describe(first)}.`
      : `Your ${first.itemName} card now has ${describe(first)}${rest
          .map((change) => `, your ${change.itemName} card ${describe(change)}`)
          .join("")}.`;
  return { title: "New Roots stamp!", body: `${lead} Tap to see your progress.` };
}
