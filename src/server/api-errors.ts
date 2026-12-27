// Domain errors (spec §4.3). Messages are fixed, en-IE, and tell the person what to do (§6.4).
// The first six codes are the spec's contract; the rest are additive.

export const DOMAIN_ERRORS = {
  IDEMPOTENCY_CONFLICT: {
    status: 409,
    message: "This operation was already used for something else. Find the card again.",
  },
  MEMBER_NOT_FOUND: { status: 404, message: "No card with that code. Check it and scan again." },
  NEGATIVE_BALANCE: { status: 409, message: "A balance can’t go below zero." },
  REWARD_NOT_AVAILABLE: { status: 409, message: "This card has no reward ready yet." },
  UNKNOWN_PROGRAM: { status: 400, message: "That card type doesn’t exist." },
  NOTHING_TO_ADD: { status: 400, message: "Pick at least one item." },

  TOO_MANY_ITEMS: { status: 400, message: "One sale can have up to 20 items.", field: "items" },
  CARD_CLAIM_FAILED: {
    status: 409,
    message: "That card can’t be added to a new account. Ask the team at the counter.",
    field: "claimMemberCode",
  },
  EMAIL_TAKEN: {
    status: 409,
    message: "There’s already an account with that email. Sign in instead.",
    field: "email",
  },
  PHONE_TAKEN: {
    status: 409,
    message: "That mobile number is on another account. Use a different one or sign in.",
    field: "phone",
  },
  WRONG_CURRENT_PASSWORD: {
    status: 403,
    message: "That isn’t your current password. Try again.",
    field: "current",
  },
  WRONG_PASSWORD: {
    status: 403,
    message: "That password isn’t right. Try again.",
    field: "password",
  },
  PROFILE_NOT_FOUND: { status: 404, message: "We couldn’t find your card. Sign in again." },
  CUSTOMER_NOT_FOUND: { status: 404, message: "That customer doesn’t exist any more." },
  PROMOTION_NOT_FOUND: { status: 404, message: "That offer doesn’t exist any more." },
  PRODUCT_NOT_FOUND: { status: 404, message: "That product doesn’t exist any more." },
  TASK_NOT_FOUND: { status: 404, message: "That task isn’t on the list any more. Pull to refresh." },
  STAFF_NOT_FOUND: { status: 404, message: "That person isn’t on the team any more." },
  STOCK_ITEM_NOT_FOUND: {
    status: 404,
    message: "That item isn’t on the stock list any more. Refresh and count again.",
  },
  ALREADY_ON_TEAM: { status: 409, message: "They’re already on the team.", field: "email" },
  INVITE_EXPIRED: { status: 410, message: "Invites last 7 days. Ask your manager to send a new one." },
  CANT_CHANGE_SELF: { status: 409, message: "You can’t turn off your own access." },
  CANT_CHANGE_OWNER: { status: 403, message: "Only an owner can change an owner’s access." },
  LAST_OWNER: { status: 409, message: "The café needs at least one owner." },
  QUIET_HOURS: { status: 400, message: "That’s inside quiet hours. Pick another time.", field: "sendAt" },
  SEND_TIME_PAST: { status: 400, message: "That time has passed. Pick a later one.", field: "sendAt" },
  CAMPAIGN_NOT_FOUND: { status: 404, message: "That message doesn’t exist any more." },
  CAMPAIGN_ALREADY_SENT: { status: 409, message: "It has already gone out, so it can’t be cancelled." },
  NO_BIRTHDAYS: { status: 409, message: "Sign-up doesn’t ask for a birthday, so this can’t be turned on." },
  ALREADY_CLOCKED_IN: { status: 409, message: "You’re already clocked in. Pull to refresh." },
  NOT_CLOCKED_IN: { status: 409, message: "You’re not clocked in. Clock in first." },
  ALREADY_ON_BREAK: { status: 409, message: "You’re already on a break." },
  NOT_ON_BREAK: { status: 409, message: "You’re not on a break. Pull to refresh." },
  NO_SHIFT_TODAY: {
    status: 409,
    message: "You’re not on the rota today. Ask a manager to add your shift, then clock in.",
  },
  LOCATION_REQUIRED: {
    status: 400,
    message: "We need your location to record this. Turn on Location for Roots and try again.",
    field: "latitude",
  },
  PUNCH_NOT_FOUND: { status: 404, message: "That clock entry isn’t there any more. Refresh the list." },
  PUNCH_IN_FUTURE: { status: 400, message: "That time hasn’t happened yet. Pick an earlier one.", field: "at" },
  RESET_LINK_EXPIRED: {
    status: 410,
    message: "Links work once, for 30 minutes. Ask for a new one and use the latest email.",
  },
} as const satisfies Record<string, { status: number; message: string; field?: string }>;

export type DomainErrorCode = keyof typeof DOMAIN_ERRORS;

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly status: number;
  readonly field: string | undefined;

  constructor(code: DomainErrorCode) {
    const entry: { status: number; message: string; field?: string } = DOMAIN_ERRORS[code];
    super(entry.message);
    this.name = "DomainError";
    this.code = code;
    this.status = entry.status;
    this.field = entry.field;
  }
}

export function isDomainError(error: unknown, code?: DomainErrorCode): error is DomainError {
  return error instanceof DomainError && (code === undefined || error.code === code);
}
