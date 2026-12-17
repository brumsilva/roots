import type { CSSProperties } from "react";

/** The wavy edge between a coloured poster and the cream content, echoing the mascot's stripes. */
export function Wave({
  fill = "var(--surface)",
  height = 28,
  style,
}: {
  fill?: string;
  height?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      className="onda"
      viewBox="0 0 390 30"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ bottom: "-1px", height: `${height}px`, ...style }}
    >
      <path d="M0 16C50 -2 96 -2 150 12s104 14 152 2 66-12 88-6v24H0z" fill={fill} />
    </svg>
  );
}
