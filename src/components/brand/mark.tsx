import type { CSSProperties } from "react";
import { cx } from "@/lib/cx";

/**
 * One-colour artwork from the handoff (mascot poses, wordmark, giant digits), drawn with the
 * `.mk .m-*` CSS masks of roots.css so it takes `color`. Always decorative for screen readers.
 */
export type MarkName =
  | "run"
  | "walk"
  | "zen"
  | "danca"
  | "garcom"
  | "corre"
  | "word"
  | "wordm"
  | "lr"
  | "lo"
  | "lt"
  | "ls"
  | "dfree"
  | "dm1"
  | "dm2"
  | `d${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10}`;

/** viewBox width ÷ height of each mask, for sizing by height. */
export const MARK_RATIO: Record<MarkName, number> = {
  run: 686 / 500,
  walk: 565 / 500,
  zen: 494 / 400,
  danca: 442 / 450,
  garcom: 552 / 450,
  corre: 437 / 360,
  word: 1878 / 500,
  wordm: 1878 / 500,
  lr: 408 / 500,
  lo: 372 / 500,
  lt: 396 / 500,
  ls: 385 / 500,
  d1: 279 / 500,
  d2: 384 / 500,
  d3: 376 / 500,
  d4: 395 / 500,
  d5: 382 / 500,
  d6: 412 / 500,
  d7: 364 / 500,
  d8: 410 / 500,
  d9: 412 / 500,
  d10: 767 / 500,
  dfree: 1663 / 500,
  dm1: 646 / 500,
  dm2: 756 / 500,
};

export function Mark({
  name,
  width,
  height,
  color = "currentColor",
  className,
  style,
}: {
  name: MarkName;
  width?: number;
  height: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const w = width ?? Math.round(height * MARK_RATIO[name]);
  return (
    <span
      className={cx("mk", `m-${name}`, className)}
      aria-hidden="true"
      style={{ width: `${w}px`, height: `${height}px`, color, ...style }}
    />
  );
}

/** The ROOTS wordmark, read as "Roots". */
export function Wordmark({
  height = 28,
  color = "currentColor",
  style,
}: {
  height?: number;
  color?: string;
  style?: CSSProperties;
}) {
  return (
    <div role="img" aria-label="Roots" style={style}>
      <Mark name="word" height={height} color={color} />
    </div>
  );
}

/** A big number glyph for "stamps to go". 0 means a reward is ready ("FREE"). */
export function BigNumber({
  value,
  height = 232,
  color,
  style,
}: {
  value: number;
  height?: number;
  color?: string;
  style?: CSSProperties;
}) {
  if (value <= 0) return <Mark name="dfree" height={Math.round(height * 0.4526)} color={color} style={style} />;
  const name = `d${Math.min(10, value)}` as MarkName;
  return <Mark name={name} height={height} color={color} style={style} />;
}
