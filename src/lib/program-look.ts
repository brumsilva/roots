import type { MarkName } from "@/components/brand/mark";
import type { ProgramBalance, ProgramColor } from "./types";

// One colour per card (01-design-system.md): coffee blush, bowls berry, sandwiches peach;
// a ready reward is terracotta.

export type ProgramLook = {
  /** Word used in copy: "3 coffees to your free one". */
  word: string;
  field: string;
  text: string;
  mascotColor: string;
  mascot: MarkName;
  /** Animation class on the mascot wrapper. */
  motion: "corre" | "flutua" | "danca";
  /** Segmented control and CTA tone: light or dark field. */
  tone: "claro" | "escuro";
  /** The poster line under the big number, two lines. */
  line: [string, string];
  /** Mascot placement on the 390 pt poster. */
  place: { right: number; top: number; width: number; height: number };
  product: "coffee" | "bowl" | "sandwich";
};

const LOOKS: Record<string, ProgramLook> = {
  coffee: {
    word: "coffee",
    field: "var(--blush)",
    text: "var(--on-accent)",
    mascotColor: "var(--terracotta)",
    mascot: "corre",
    motion: "corre",
    tone: "claro",
    line: ["to", "your free one"],
    place: { right: 2, top: 170, width: 274, height: 226 },
    product: "coffee",
  },
  bowl: {
    word: "bowl",
    field: "var(--berry-print)",
    text: "#fcf4e2",
    mascotColor: "var(--peach)",
    mascot: "zen",
    motion: "flutua",
    tone: "escuro",
    line: ["to a", "small free açaí"],
    place: { right: 4, top: 176, width: 242, height: 196 },
    product: "bowl",
  },
  sandwich: {
    word: "sandwich",
    field: "var(--peach)",
    text: "var(--on-accent)",
    mascotColor: "#fcf4e2",
    mascot: "danca",
    motion: "danca",
    tone: "claro",
    line: ["to", "a free açaí"],
    place: { right: 0, top: 156, width: 232, height: 236 },
    product: "sandwich",
  },
};

/** The three card colours an owner can pick (PainelFidelidade "Card colour"). */
export const PALETTES: Record<ProgramColor, Pick<ProgramLook, "field" | "text" | "mascotColor" | "tone">> = {
  berry: { field: "var(--berry-print)", text: "var(--surface)", mascotColor: "var(--peach)", tone: "escuro" },
  peach: { field: "var(--peach)", text: "var(--on-accent)", mascotColor: "var(--surface)", tone: "claro" },
  blush: { field: "var(--blush)", text: "var(--on-accent)", mascotColor: "var(--terracotta)", tone: "claro" },
};

export function lookFor(program: Pick<ProgramBalance, "id" | "itemName" | "color">): ProgramLook {
  const base = LOOKS[program.id] ?? { ...LOOKS.coffee!, word: program.itemName };
  return program.color ? { ...base, ...PALETTES[program.color] } : base;
}

/** "1 regular coffee, free" → "coffee"; "1 small açaí, free" → "açaí". */
export function rewardWord(reward: string): string {
  return (
    reward
      .replace(/,\s*free$/i, "")
      .trim()
      .split(/\s+/)
      .at(-1) ?? reward
  );
}

export const stampsToGo = (program: ProgramBalance) =>
  program.ready > 0 ? 0 : program.stampsRequired - program.progress;
