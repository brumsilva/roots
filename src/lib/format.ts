// en-IE formatting in the café's time zone (design: "€4.50", "2pm to 5pm", "14 Dec").

const TZ = "Europe/Dublin";

export const euro = (value: number) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" }).format(value);

export const euroCents = (cents: number) => euro(cents / 100);

/** "14 Dec" */
export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso));

/** "Tuesday 15 December" */
export const longDate = (iso: string | Date) =>
  new Intl.DateTimeFormat("en-IE", { weekday: "long", day: "numeric", month: "long", timeZone: TZ }).format(
    new Date(iso),
  );

/** "2pm", "10:30am" */
export function clock(iso: string | Date): string {
  const parts = new Intl.DateTimeFormat("en-IE", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: TZ,
  }).formatToParts(new Date(iso));
  const hour = parts.find((p) => p.type === "hour")?.value ?? "";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const period = (parts.find((p) => p.type === "dayPeriod")?.value ?? "").toLowerCase().replace(/\./g, "");
  return `${hour}${minute === "00" ? "" : `:${minute}`}${period}`;
}

/** "10:02" (24 h), for "your card as of 10:02". */
export const time24 = (iso: string | Date) =>
  new Intl.DateTimeFormat("en-IE", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ }).format(
    new Date(iso),
  );

/** "1 coffee", "3 coffees", "2 sandwiches". */
export function plural(count: number, word: string): string {
  if (count === 1) return `${count} ${word}`;
  const many = /(s|sh|ch|x|z)$/.test(word) ? `${word}es` : `${word}s`;
  return `${count} ${many}`;
}

export const initials = (first?: string | null, last?: string | null) =>
  `${(first ?? "").trim().charAt(0)}${(last ?? "").trim().charAt(0)}`.toUpperCase() || "?";

/** "2 December" */
export const dayMonth = (iso: string) =>
  new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "long", timeZone: TZ }).format(new Date(iso));

/** "2026-12-17" in the café’s time zone. */
export const dublinDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ }).format(date);

/** "2pm" today, "yesterday", then "12 Dec" (Avisos). */
export function whenShort(iso: string, now = new Date()): string {
  const day = dublinDay(new Date(iso));
  if (day === dublinDay(now)) return clock(iso);
  if (day === dublinDay(new Date(now.getTime() - 86_400_000))) return "yesterday";
  return shortDate(iso);
}

/** "Today", "Yesterday", then "12 Dec" (PainelClientes "Last visit"). */
export function lastVisit(iso: string | null, now = new Date()): string {
  if (!iso) return "Not yet";
  const day = dublinDay(new Date(iso));
  if (day === dublinDay(now)) return "Today";
  if (day === dublinDay(new Date(now.getTime() - 86_400_000))) return "Yesterday";
  return shortDate(iso);
}

/** "14 Dec, 8:41am" */
export const dateAndClock = (iso: string) => `${shortDate(iso)}, ${clock(iso)}`;

/** "BEdX jlUN 4tvl 32a4 WVdu": the card code in groups of four, easy to read out and type. */
export function groupedCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, "$1 ");
}
