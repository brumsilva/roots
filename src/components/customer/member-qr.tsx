"use client";

import QRCode from "qrcode";
import { useMemo } from "react";

/**
 * The member QR, drawn on the device as crisp SVG squares (ECC M, like the server PNG of API-C11),
 * so the card still works at the counter with no signal.
 */
export function MemberQr({ code, size = 184, label }: { code: string; size?: number; label: string }) {
  const { count, path } = useMemo(() => {
    const qr = QRCode.create(code, { errorCorrectionLevel: "M" });
    const n = qr.modules.size;
    let d = "";
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (qr.modules.get(x, y)) d += `M${x} ${y}h1v1h-1z`;
      }
    }
    return { count: n, path: d };
  }, [code]);
  return (
    <svg
      role="img"
      aria-label={label}
      width={size}
      height={size}
      viewBox={`0 0 ${count} ${count}`}
      shapeRendering="crispEdges"
      style={{ display: "block" }}
    >
      <path d={path} fill="#282627" />
    </svg>
  );
}
