import { dublinDay, shortDate } from "./format";
import type { Promotion } from "./types";

// Pure helpers for the offers screens (PainelPromocoes, PainelPromocao, PainelGeral). Days are ISO
// weekdays (1 = Monday); times are "HH:MM" in the café's time zone.

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** "14:00" → "2pm", "07:30" → "7:30am". */
export function hourText(hhmm: string): string {
  const hours = Number(hhmm.slice(0, 2));
  const minutes = hhmm.slice(3, 5);
  return `${hours % 12 || 12}${minutes === "00" ? "" : `:${minutes}`}${hours < 12 ? "am" : "pm"}`;
}

export function hoursText(start?: string | null, end?: string | null): string {
  if (start && end) return `${hourText(start)} to ${hourText(end)}`;
  if (start) return `from ${hourText(start)}`;
  if (end) return `until ${hourText(end)}`;
  return "all day";
}

/** [2, 4] → "Tue and Thu"; [1..5] → "Mon to Fri"; [] → "Every day". */
export function daysText(days: number[] = []): string {
  const sorted = [...new Set(days)].sort();
  if (sorted.length === 0 || sorted.length === 7) return "Every day";
  const runs: number[][] = [];
  for (const day of sorted) {
    const last = runs.at(-1);
    if (last && day === last.at(-1)! + 1) last.push(day);
    else runs.push([day]);
  }
  const parts = runs.flatMap((run) =>
    run.length >= 3 ? [`${WEEKDAYS[run[0]! - 1]} to ${WEEKDAYS[run.at(-1)! - 1]}`] : run.map((d) => WEEKDAYS[d - 1]!),
  );
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

/** "Tue and Thu, 2pm to 5pm" or "15 to 19 Dec". */
export function whenText(offer: Promotion): string {
  const dates =
    offer.starts_at && offer.ends_at
      ? `${shortDate(offer.starts_at).split(" ")[0]} to ${shortDate(new Date(Date.parse(offer.ends_at) - 1).toISOString())}`
      : offer.ends_at
        ? `Until ${shortDate(new Date(Date.parse(offer.ends_at) - 1).toISOString())}`
        : null;
  const days = offer.days?.length ? daysText(offer.days) : null;
  const hours = offer.start_time || offer.end_time ? hoursText(offer.start_time, offer.end_time) : null;
  return [dates, days, hours].filter(Boolean).join(", ") || "Every day, all day";
}

export const limitText = (limit?: number | null) => (limit ? `${limit} a day each` : "No limit");

export type OfferStatus = "Running" | "Scheduled" | "Paused" | "Ended";

export function offerStatus(offer: Promotion, now: Date): OfferStatus {
  if (offer.ends_at && Date.parse(offer.ends_at) <= now.getTime()) return "Ended";
  if (!offer.active) return "Paused";
  if (offer.starts_at && Date.parse(offer.starts_at) > now.getTime()) return "Scheduled";
  return "Running";
}

/** Café days ("YYYY-MM-DD") of this week, Monday first. */
export function weekOf(now: Date): string[] {
  const today = dublinDay(now);
  const noon = new Date(`${today}T12:00:00Z`);
  const isoDow = ((noon.getUTCDay() + 6) % 7) + 1;
  return Array.from({ length: 7 }, (_, i) =>
    new Date(noon.getTime() + (i + 1 - isoDow) * 86_400_000).toISOString().slice(0, 10),
  );
}

/** Whether the offer runs on that café day (dates and weekday; hours aside). */
export function runsOn(offer: Promotion, day: string): boolean {
  if (offer.starts_at && dublinDay(new Date(offer.starts_at)) > day) return false;
  if (offer.ends_at && dublinDay(new Date(Date.parse(offer.ends_at) - 1)) < day) return false;
  const isoDow = ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  return !offer.days?.length || offer.days.includes(isoDow);
}

/** Runs of consecutive days in the week as [first, last] column indexes. */
export function weekBars(offer: Promotion, week: string[]): [number, number][] {
  const bars: [number, number][] = [];
  week.forEach((day, i) => {
    if (!runsOn(offer, day)) return;
    const last = bars.at(-1);
    if (last && last[1] === i - 1) last[1] = i;
    else bars.push([i, i]);
  });
  return bars;
}

const minutes = (hhmm: string | null | undefined, fallback: number) =>
  hhmm ? Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) : fallback;

/** The first two running offers whose hours meet today, with the shared window. */
export function overlapToday(offers: Promotion[], now: Date): { a: Promotion; b: Promotion; window: string } | null {
  const today = dublinDay(now);
  const live = offers.filter((offer) => offerStatus(offer, now) === "Running" && runsOn(offer, today));
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i]!;
      const b = live[j]!;
      const from = Math.max(minutes(a.start_time, 0), minutes(b.start_time, 0));
      const to = Math.min(minutes(a.end_time, 1440), minutes(b.end_time, 1440));
      if (from < to) {
        const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
        const window = from === 0 && to === 1440 ? "all day" : `from ${hoursText(hhmm(from), hhmm(to % 1440 || 1439))}`;
        return { a, b, window };
      }
    }
  }
  return null;
}
