import { hourText } from "./offers";

// Message limits shared by the server and the PainelNotificacoes form.

export type QuietHours = { quietFrom: string; quietUntil: string };

const toMinutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/** Quiet hours may cross midnight (21:00 to 08:00). Equal ends mean no quiet hours. */
export function quietAt(minutes: number, limits: QuietHours): boolean {
  const from = toMinutes(limits.quietFrom);
  const until = toMinutes(limits.quietUntil);
  if (from === until) return false;
  return from > until ? minutes >= from || minutes < until : minutes >= from && minutes < until;
}

export const quietAtTime = (hhmm: string, limits: QuietHours) => quietAt(toMinutes(hhmm), limits);

/** "Pick a time between 8am and 9pm." */
export const quietError = (limits: QuietHours) =>
  `Pick a time between ${hourText(limits.quietUntil)} and ${hourText(limits.quietFrom)}.`;

/** "Nobody gets more than 2 a week, or anything between 9pm and 8am." */
export function limitsText(weekly: number, limits: QuietHours): string {
  const week = weekly === 0 ? "Nobody gets offers right now" : `Nobody gets more than ${weekly} a week`;
  if (limits.quietFrom === limits.quietUntil) return `${week}.`;
  return `${week}, or anything between ${hourText(limits.quietFrom)} and ${hourText(limits.quietUntil)}.`;
}
