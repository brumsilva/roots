"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/brand/icons";
import { Mark } from "@/components/brand/mark";
import { codeFromScan, createQrDetector } from "./qr-scanner";

export type Latest = { id: string; who: string; what: string; at: string };
type CameraState = "starting" | "scanning" | "denied" | "unsupported";

const COPY: Record<CameraState | "looking", [string, string]> = {
  starting: ["Point at the customer’s QR", ""],
  scanning: ["Point at the customer’s QR", ""],
  looking: ["Finding the card…", ""],
  denied: ["Camera access is off", "Allow the camera in Settings, or type the code below."],
  unsupported: ["This phone can’t scan codes", "Type the code from the customer’s card below."],
};

/** design-handoff/source/BalcaoEscanear with BtDenied, BtNoScan and BtNotFound. */
export function CounterScan({
  firstName,
  looking,
  notFound,
  latest,
  onCode,
}: {
  firstName: string;
  looking: boolean;
  notFound: boolean;
  latest: Latest[];
  onCode: (code: string) => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [camera, setCamera] = useState<CameraState>("starting");
  const [typed, setTyped] = useState("");
  const busy = useRef(looking);
  useEffect(() => {
    busy.current = looking;
  }, [looking]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let frame = 0;
    (async () => {
      const detector = await createQrDetector();
      if (!detector || !navigator.mediaDevices?.getUserMedia) return setCamera("unsupported");
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      } catch (error) {
        const name = (error as DOMException).name;
        return setCamera(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unsupported");
      }
      if (stopped || !video.current) return stream.getTracks().forEach((track) => track.stop());
      video.current.srcObject = stream;
      await video.current.play().catch(() => undefined);
      setCamera("scanning");
      const tick = async () => {
        if (stopped || !video.current) return;
        if (!busy.current && video.current.readyState >= 2) {
          const [hit] = await detector.detect(video.current).catch(() => []);
          if (hit?.rawValue) onCode(codeFromScan(hit.rawValue));
        }
        frame = window.setTimeout(tick, 250);
      };
      void tick();
    })();
    return () => {
      stopped = true;
      clearTimeout(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [onCode]);

  const find = (event: FormEvent) => {
    event.preventDefault();
    if (typed.trim()) onCode(codeFromScan(typed));
  };

  const [title, detail] = COPY[looking ? "looking" : camera];
  const off = camera === "denied" || camera === "unsupported";

  return (
    <div className="rola" style={{ gap: "22px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 className="dm" style={{ fontSize: "44px" }}>
          Scan
        </h1>
        <span className="sm">{firstName}</span>
      </div>
      <div
        style={{
          position: "relative",
          marginTop: "34px",
          height: "270px",
          borderRadius: "28px",
          background: "#3b3839",
          display: "grid",
          placeItems: "center",
          padding: "0 44px",
        }}
      >
        <div style={{ position: "absolute", left: "128px", top: "-89px", lineHeight: "0" }}>
          <span className="bicho flutua">
            <Mark name="zen" width={119} height={96} color="var(--peach)" />
          </span>
        </div>
        {!off ? (
          <>
            <video
              ref={video}
              muted
              playsInline
              aria-hidden="true"
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                borderRadius: "28px",
                opacity: camera === "scanning" ? 0.55 : 0,
              }}
            />
            <div style={{ position: "absolute", inset: "0" }} aria-hidden="true">
              <span
                style={{
                  position: "absolute",
                  left: "44px",
                  top: "30px",
                  borderLeft: "4px solid var(--peach)",
                  borderTop: "4px solid var(--peach)",
                  borderRadius: "16px 0 0 0",
                  width: "44px",
                  height: "44px",
                }}
              />
              <span
                style={{
                  position: "absolute",
                  right: "44px",
                  top: "30px",
                  borderRight: "4px solid var(--peach)",
                  borderTop: "4px solid var(--peach)",
                  borderRadius: "0 16px 0 0",
                  width: "44px",
                  height: "44px",
                }}
              />
              <span
                style={{
                  position: "absolute",
                  left: "44px",
                  bottom: "30px",
                  borderLeft: "4px solid var(--peach)",
                  borderBottom: "4px solid var(--peach)",
                  borderRadius: "0 0 0 16px",
                  width: "44px",
                  height: "44px",
                }}
              />
              <span
                style={{
                  position: "absolute",
                  right: "44px",
                  bottom: "30px",
                  borderRight: "4px solid var(--peach)",
                  borderBottom: "4px solid var(--peach)",
                  borderRadius: "0 0 16px 0",
                  width: "44px",
                  height: "44px",
                }}
              />
            </div>
          </>
        ) : null}
        <div
          style={{
            position: "relative",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            alignItems: "center",
          }}
        >
          {off ? <Icon name="camera" size={32} /> : null}
          <p className="st" role="status">
            {title}
          </p>
          {detail ? <p className="sm">{detail}</p> : null}
        </div>
      </div>
      <form onSubmit={find} style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
        <label className="campo" style={{ flex: "1" }}>
          Or type the code
          <input
            className="inp"
            type="text"
            placeholder="e.g. 7kQ2vX9p"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            style={{ color: "var(--ink)" }}
          />
        </label>
        <button
          className="brm-btn brm-btn-secondary brm-btn-sm"
          type="submit"
          style={{ minHeight: "48px" }}
          disabled={looking}
        >
          Find
        </button>
      </form>
      {notFound ? (
        <p className="aviso sm" role="alert">
          No card with that code. Check it and scan again.
        </p>
      ) : null}
      {latest.length > 0 ? (
        <section>
          <h2 className="st">Latest</h2>
          {latest.map((item, index) => (
            <div
              key={item.id}
              className="sm"
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "10px 0",
                borderTop: index ? "2px solid #4b4849" : undefined,
              }}
            >
              <span>{item.who}</span>
              <span>
                {item.what}, {item.at}
              </span>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  );
}
