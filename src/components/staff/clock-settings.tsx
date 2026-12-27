"use client";

import { useState } from "react";
import { Button } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";

type ShopLocation = { name: string; latitude: number | null; longitude: number | null; radiusM: number };

/** Where the shop is for the time clock's "at the shop" check (CLK-API-11). Owners only. */
export function ClockSettings({ initial }: { initial: ShopLocation }) {
  const [latitude, setLatitude] = useState(initial.latitude?.toString() ?? "");
  const [longitude, setLongitude] = useState(initial.longitude?.toString() ?? "");
  const [radius, setRadius] = useState(String(initial.radiusM));
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const here = () => {
    setError(null);
    if (!("geolocation" in navigator)) {
      setError("This browser can’t share where you are. Type the coordinates instead.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLatitude(position.coords.latitude.toFixed(6));
        setLongitude(position.coords.longitude.toFixed(6));
        setMessage(`Got it, to about ${Math.round(position.coords.accuracy)} m. Save to use it.`);
      },
      () => setError("We couldn’t get your location. Allow it in the browser, or type the coordinates."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    setMessage(null);
    const lat = latitude.trim() === "" ? null : Number(latitude);
    const lng = longitude.trim() === "" ? null : Number(longitude);
    try {
      const saved = await api<ShopLocation>("/api/staff/settings/clock", {
        method: "PATCH",
        body: { latitude: lat, longitude: lng, radiusM: Number(radius) },
      });
      setMessage(
        saved.latitude === null
          ? "Saved. Without a place, every tap is recorded with no location check."
          : `Saved. Taps within ${saved.radiusM} m count as at the shop.`,
      );
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : NO_ANSWER);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
      <h2 className="tt">Time clock</h2>
      <div className="card" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <p className="sm mu">
          When someone clocks in, out or takes a break, the app checks they’re near {initial.name}. A tap further away
          is still recorded; the manager sees it in Team. Exact coordinates are deleted after 90 days.
        </p>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <label className="campo" style={{ flex: "1 1 160px" }}>
            Latitude
            <input
              className="inp num"
              inputMode="decimal"
              value={latitude}
              onChange={(e) => setLatitude(e.target.value)}
              placeholder="53.3412"
            />
          </label>
          <label className="campo" style={{ flex: "1 1 160px" }}>
            Longitude
            <input
              className="inp num"
              inputMode="decimal"
              value={longitude}
              onChange={(e) => setLongitude(e.target.value)}
              placeholder="-6.2630"
            />
          </label>
          <label className="campo" style={{ flex: "1 1 120px" }}>
            Radius (metres)
            <input className="inp num" inputMode="numeric" value={radius} onChange={(e) => setRadius(e.target.value)} />
          </label>
        </div>
        {error ? (
          <p className="aviso sm" role="alert">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="sm" role="status">
            {message}
          </p>
        ) : null}
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
          <Button onClick={here}>Use where I am now</Button>
          <Button variant="primary" onClick={save} disabled={busy} aria-busy={busy}>
            Save the place
          </Button>
        </div>
      </div>
    </section>
  );
}
