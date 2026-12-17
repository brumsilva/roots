import Link from "next/link";
import type { ReactNode } from "react";
import { Mark } from "@/components/brand/mark";

/** The website top bar (WebHome, WebJoin, WebCard): ROOTS on the left, links on the right. */
export function WebHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="topo" style={{ padding: "24px 0" }}>
      <Link className="foco" href="/" style={{ textDecoration: "none", color: "inherit" }}>
        <span role="img" aria-label="Roots" style={{ display: "block" }}>
          <Mark name="word" width={139} height={37} />
        </span>
      </Link>
      <div className="ch">{children}</div>
    </header>
  );
}
