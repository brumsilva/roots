import type { CSSProperties } from "react";
import { Icon } from "./icons";

const LEAVES = "M24 12C21 4 12 3 7 8c6 3 12 4 17 4zM24 12c1-7 9-10 16-6-3 5-10 7-16 6z";
const STRIPES = "M5 25q10-7 19-3t19-5M5 33q10-7 19-3t19-5M8 41q9-6 17-3t16-5";
/** Each stamp is stuck on at a slightly different angle, repeating every 7. */
export const STAMP_TILT = [-9, 6, -4, 10, -7, 4, -11];

/** The açaí sticker: berry fruit with a cream outline, like a printed sticker. */
export function StampSticker({ size = 34, tilt = 0, style }: { size?: number; tilt?: number; style?: CSSProperties }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      aria-hidden="true"
      style={{ flex: "none", overflow: "visible", transform: `rotate(${tilt}deg)`, ...style }}
    >
      <g fill="#fffaf0" stroke="#fffaf0" strokeWidth="9" strokeLinejoin="round">
        <path d={LEAVES} />
        <ellipse cx="24" cy="29" rx="17.5" ry="16.5" />
      </g>
      <path d={LEAVES} fill="none" stroke="var(--berry-print)" strokeWidth="2.4" strokeLinejoin="round" />
      <ellipse cx="24" cy="29" rx="17.5" ry="16.5" fill="var(--berry-print)" />
      <path d={STRIPES} fill="none" stroke="#fffaf0" strokeWidth="2.6" />
    </svg>
  );
}

export function EmptyStamp({ size, color, last }: { size: number; color: string; last?: boolean }) {
  return (
    <span
      style={{
        width: `${size}px`,
        height: `${size}px`,
        boxSizing: "border-box",
        border: `2px dashed ${color}`,
        borderRadius: "50%",
        display: "grid",
        placeItems: "center",
        color,
      }}
    >
      {last ? <Icon name="gift" size={size > 40 ? 22 : 18} /> : null}
    </span>
  );
}

/**
 * The row of stamps on a card poster: one image with "7 of 10 stamps" (01-design-system.md).
 * 34 px stickers on the 10-stamp card, 46 px on the 6 and 7 stamp cards.
 */
export function StampRow({
  filled,
  goal,
  emptyColor,
  animate = true,
  style,
}: {
  filled: number;
  goal: number;
  emptyColor: string;
  animate?: boolean;
  style?: CSSProperties;
}) {
  const big = goal <= 7;
  const sticker = big ? 46 : 34;
  const empty = big ? 44 : 32;
  return (
    <div
      role="img"
      aria-label={`${filled} of ${goal} stamps`}
      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: "48px", ...style }}
    >
      {Array.from({ length: goal }, (_, index) =>
        index < filled ? (
          <span
            key={index}
            className={animate ? "cola" : undefined}
            style={{ animationDelay: `${250 + index * 35}ms`, display: "grid", placeItems: "center" }}
          >
            <StampSticker size={sticker} tilt={STAMP_TILT[index % STAMP_TILT.length]} />
          </span>
        ) : (
          <EmptyStamp key={index} size={empty} color={emptyColor} last={index === goal - 1} />
        ),
      )}
    </div>
  );
}
