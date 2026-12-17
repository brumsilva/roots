import { hourText } from "./offers";

// PainelEquipe helpers. Pure, so the rota maths is tested without a database.

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const hhmm = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

export type Bar = { who: string; left: number; width: number };

/** Bars for "Today’s shifts", as percentages of the opening hours. */
export function shiftBars(
  shifts: { who: string; starts: string; ends: string }[],
  opensAt: string,
  closesAt: string,
): Bar[] {
  const open = minutes(opensAt);
  const span = Math.max(1, minutes(closesAt) - open);
  const pct = (m: number) => Math.min(100, Math.max(0, ((m - open) / span) * 100));
  return shifts.map((s) => {
    const left = pct(minutes(s.starts));
    return { who: s.who, left: Math.round(left * 10) / 10, width: Math.round((pct(minutes(s.ends)) - left) * 10) / 10 };
  });
}

/** The labels under the rota: opening, the middle hour, closing. */
export function rotaTicks(opensAt: string, closesAt: string): string[] {
  const middle = Math.round((minutes(opensAt) + minutes(closesAt)) / 120) * 60;
  return [hourText(opensAt), hourText(hhmm(middle)), hourText(closesAt)];
}

/**
 * The first stretch, inside opening hours, when one person is on their own:
 * "From 3pm to 5pm Júlia is alone." Nobody on shift at all is not "alone".
 */
export function aloneText(
  shifts: { who: string; starts: string; ends: string }[],
  opensAt: string,
  closesAt: string,
): string {
  if (!shifts.length) return "No shifts today.";
  const open = minutes(opensAt);
  const close = minutes(closesAt);
  let start: number | null = null;
  let who = "";
  for (let m = open; m <= close; m += 5) {
    const on = shifts.filter((s) => minutes(s.starts) <= m && m < minutes(s.ends));
    const single = m < close && on.length === 1 ? on[0]!.who : null;
    if (single && start === null) {
      start = m;
      who = single;
    } else if (start !== null && single !== who) {
      return `From ${hourText(hhmm(start))} to ${hourText(hhmm(m))} ${who} is alone.`;
    }
  }
  return "Nobody is on their own today.";
}

/** "Now", "12 min ago", "1 h ago", "12 Dec"; "Not yet" before the first sign-in. */
export function lastSeen(iso: string | null, now: Date, sameDay: boolean, date: string): string {
  if (!iso) return "Not yet";
  const ago = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000));
  if (ago < 2) return "Now";
  if (ago < 60) return `${ago} min ago`;
  if (sameDay) return `${Math.floor(ago / 60)} h ago`;
  return date;
}

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];

/** "Five people, three roles." */
export function teamLine(people: number, roles: number): string {
  const word = (n: number) => WORDS[n] ?? String(n);
  return `${word(people)} ${people === 1 ? "person" : "people"}, ${word(roles).toLowerCase()} ${roles === 1 ? "role" : "roles"}.`;
}
