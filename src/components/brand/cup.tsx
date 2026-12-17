/** The tilted takeaway cup from the empty states (PtEmpty), in brand tokens. */
export function EmptyCup({ size = 112 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      style={{ flex: "none", overflow: "visible", transform: "rotate(-8deg)" }}
    >
      <g stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M17 24h30l-4 34H21z" fill="var(--surface-raised)" />
        <path d="M14 15h36v9H14z" fill="var(--berry)" />
        <path d="M20 8h24l2 7H18z" fill="var(--surface-raised)" />
        <path d="M19 34h26l-1.6 13H20.6z" fill="var(--terracotta)" />
      </g>
    </svg>
  );
}
