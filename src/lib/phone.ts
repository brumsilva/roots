import { z } from "zod";

const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Normalises an Irish-first phone number to E.164 (spec §4.1).
 * `0871234567` → `+353871234567`. Returns null when the result isn't valid E.164.
 */
export function normalizePhone(raw: string): string | null {
  const compact = raw.replace(/[\s().-]/g, "");
  let candidate: string;
  if (compact.startsWith("+")) candidate = compact;
  else if (compact.startsWith("00")) candidate = `+${compact.slice(2)}`;
  else if (compact.startsWith("353")) candidate = `+${compact}`;
  else if (compact.startsWith("0")) candidate = `+353${compact.slice(1)}`;
  else candidate = compact;
  return E164.test(candidate) ? candidate : null;
}

export const PHONE_HINT = "Enter a mobile number like 087 123 4567 or +353 87 123 4567.";

export const phoneSchema = z
  .string({ message: PHONE_HINT })
  .max(32, PHONE_HINT)
  .transform((value, ctx) => {
    const phone = normalizePhone(value.trim());
    if (!phone) {
      ctx.addIssue({ code: "custom", message: PHONE_HINT });
      return z.NEVER;
    }
    return phone;
  });

/** "+353851234567" → "+353 85 123 4567" for Irish mobiles; other numbers stay as stored. */
export function displayPhone(e164: string): string {
  const irish = /^\+353(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return irish ? `+353 ${irish[1]} ${irish[2]} ${irish[3]}` : e164;
}
