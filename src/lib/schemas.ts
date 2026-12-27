import { z } from "zod";
import { phoneSchema } from "./phone";
import { ALLERGENS, CUSTOMER_FILTERS, GENDERS, OFFER_KINDS, PROGRAM_COLORS } from "./types";

// Request schemas shared by the API (server) and forms (client). Messages are en-IE and actionable.

const trimmed = (label: string, min: number, max: number) =>
  z
    .string({ message: `Enter your ${label}.` })
    .trim()
    .min(min, min === 1 ? `Enter your ${label}.` : `Use at least ${min} characters.`)
    .max(max, `Keep it under ${max + 1} characters.`);

export const emailSchema = z
  .string({ message: "Enter your email." })
  .trim()
  .toLowerCase()
  .max(254, "That email is too long.")
  .pipe(z.email({ message: "Enter an email like name@example.ie." }));

export const newPasswordSchema = z
  .string({ message: "Choose a password." })
  .min(8, "Use at least 8 characters.")
  .max(128, "Use 128 characters or fewer.");

export const genderSchema = z.enum(GENDERS, { message: "Pick one of the options." });

export const memberCodeSchema = z
  .string({ message: "Scan the code or type it in." })
  .trim()
  .min(1, "Scan the code or type it in.")
  .max(100, "That code is too long. Scan it again.");

// Customer ---------------------------------------------------------------------

export const registerSchema = z.object({
  firstName: trimmed("first name", 1, 80),
  lastName: trimmed("last name", 1, 80),
  gender: genderSchema.nullish(),
  email: emailSchema,
  phone: phoneSchema,
  password: newPasswordSchema,
  locationOptIn: z.boolean().default(false),
  marketingOptIn: z.boolean().default(false),
  claimMemberCode: z.string().trim().min(20).max(100).optional(),
});
export type RegisterBody = z.input<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string({ message: "Enter your email." }).trim().toLowerCase().min(1, "Enter your email.").max(254),
  password: z.string({ message: "Enter your password." }).min(1, "Enter your password.").max(1024),
});

export const updateProfileSchema = z.object({
  firstName: trimmed("first name", 1, 80),
  lastName: trimmed("last name", 1, 80),
  gender: genderSchema.nullable(),
  phone: phoneSchema,
  marketingOptIn: z.boolean(),
  locationOptIn: z.boolean(),
  /** Optional so older app builds keep working (AG-06). */
  cardPushOptIn: z.boolean().optional(),
});
export type UpdateProfileBody = z.input<typeof updateProfileSchema>;

export const deleteAccountSchema = z.object({
  password: z.string({ message: "Enter your password." }).min(1, "Enter your password.").max(1024),
  confirm: z.literal(true, { message: "Tick the box to confirm." }),
});

export const changePasswordSchema = z.object({
  current: z.string({ message: "Enter your current password." }).min(1, "Enter your current password.").max(1024),
  next: newPasswordSchema,
});

export const pushTokenSchema = z.object({
  token: z.string().regex(/^[0-9a-fA-F]{64}$/, "That device token isn’t valid."),
});

// Staff ------------------------------------------------------------------------

const quantity = z.number().int("Use whole numbers.").min(0).max(20, "One sale can have up to 20 items.");

export const purchaseSchema = z
  .object({
    code: memberCodeSchema,
    items: z.record(z.string().max(31), quantity).optional(),
    quantity: quantity.optional(),
  })
  .refine(
    (body) => {
      const total = body.items
        ? Object.values(body.items).reduce((sum, value) => sum + value, 0)
        : (body.quantity ?? 0);
      return total >= 1;
    },
    { message: "Pick at least one item.", path: ["items"] },
  )
  .refine(
    (body) => {
      const total = body.items
        ? Object.values(body.items).reduce((sum, value) => sum + value, 0)
        : (body.quantity ?? 0);
      return total <= 20;
    },
    { message: "One sale can have up to 20 items.", path: ["items"] },
  );

export const redeemSchema = z.object({
  code: memberCodeSchema,
  program: z.string().max(31).default("coffee"),
});

export const adjustSchema = z.object({
  code: memberCodeSchema,
  program: z.string().max(31).default("coffee"),
  delta: z
    .number({ message: "Enter how many stamps to add or remove." })
    .int("Use whole stamps.")
    .min(-20, "Change up to 20 stamps at a time.")
    .max(20, "Change up to 20 stamps at a time.")
    .refine((value) => value !== 0, "Add or remove at least one stamp."),
  note: z
    .string({ message: "Say why you’re changing the balance." })
    .trim()
    .min(3, "Say why you’re changing the balance.")
    .max(200, "Keep the reason under 200 characters."),
});

export const memberQuerySchema = z.object({ code: memberCodeSchema });

export const customersQuerySchema = z.object({
  filter: z.enum(CUSTOMER_FILTERS).default("all"),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => value || undefined),
});

const isoDate = z.iso.datetime({ offset: true, message: "Use a full date and time." });
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 14:00.");

export const promotionCreateSchema = z
  .object({
    title: z.string().trim().min(2, "Give the offer a name.").max(80, "Keep the name under 80 characters."),
    message: z.string().trim().min(2, "Say what the offer is.").max(240, "Keep it under 240 characters."),
    startsAt: isoDate.nullish(),
    endsAt: isoDate.nullish(),
    active: z.boolean().default(true),
    // PainelPromocao (optional, AG-06).
    kind: z.enum(OFFER_KINDS).optional(),
    programs: z.array(z.string().max(31)).max(10).optional(),
    days: z.array(z.number().int().min(1).max(7)).max(7).optional(),
    startTime: clockTime.nullish(),
    endTime: clockTime.nullish(),
    dailyLimit: z.number().int().min(1).max(20).nullish(),
  })
  .refine((body) => !body.startsAt || !body.endsAt || Date.parse(body.endsAt) > Date.parse(body.startsAt), {
    message: "The end has to be after the start.",
    path: ["endsAt"],
  })
  .refine((body) => !body.startTime || !body.endTime || body.endTime > body.startTime, {
    message: "The end must be after the start.",
    path: ["endTime"],
  })
  .refine((body) => body.kind !== "stamps" || (body.programs?.length ?? 0) > 0, {
    message: "Pick at least one card.",
    path: ["programs"],
  });

export const promotionPatchSchema = z.object({ active: z.boolean() });

export const uuidSchema = z.uuid({ message: "That link isn’t valid." });

export const walletGoogleSchema = z.object({ id: uuidSchema });

export const forgotPasswordSchema = z.object({
  email: z.string({ message: "Enter a valid email." }).trim().toLowerCase().email("Enter a valid email.").max(254),
});

/** Reset tokens are 32 random bytes in base64url (43 characters). */
export const resetTokenSchema = z.string().regex(/^[\w-]{43}$/, "This link isn’t valid.");

export const resetPasswordSchema = z.object({
  token: resetTokenSchema,
  password: newPasswordSchema,
});

const productFields = {
  name: z.string({ message: "Add a name." }).trim().min(1, "Add a name.").max(80, "Keep it under 80 characters."),
  summary: z.string().trim().max(120, "Keep it under 120 characters.").nullable(),
  description: z.string().trim().max(500, "Keep it under 500 characters."),
  priceCents: z
    .number({ message: "Enter a price, like 9.90." })
    .int()
    .positive("Enter a price, like 9.90.")
    .max(100_000),
  programId: z
    .string()
    .regex(/^[a-z][a-z0-9_]{1,30}$/)
    .nullable(),
  onMenu: z.boolean(),
  soldOut: z.boolean(),
  allergens: z.array(z.enum(ALLERGENS)).max(14),
  // PainelProduto "Change photo" picks one of the shop's photos (no uploads yet).
  imageUrl: z
    .string()
    .regex(/^\/photos\/[\w.-]+\.(jpg|jpeg|png|webp)$/, "Pick one of the photos.")
    .nullable(),
  photoAlt: z.string().trim().max(160, "Keep it under 160 characters.").nullable(),
  /** "What one uses": stock items and a free-text amount, like "250 g". */
  recipe: z
    .array(
      z.object({
        itemId: z.uuid({ message: "Pick an ingredient." }),
        amount: z.string().trim().min(1, "Say how much.").max(40, "Keep it under 40 characters."),
      }),
    )
    .max(20)
    .refine((rows) => new Set(rows.map((r) => r.itemId)).size === rows.length, "Each ingredient once."),
};
export const productSchema = z.object({
  ...productFields,
  summary: productFields.summary.default(null),
  description: productFields.description.default(""),
  onMenu: productFields.onMenu.default(true),
  soldOut: productFields.soldOut.default(false),
  allergens: productFields.allergens.default([]),
  imageUrl: productFields.imageUrl.default(null),
  photoAlt: productFields.photoAlt.default(null),
  recipe: productFields.recipe.optional(),
});
export type ProductBody = z.infer<typeof productSchema>;
/** PATCH: only what is sent changes. */
export const productPatchSchema = z.object(productFields).partial();
export type ProductPatch = z.infer<typeof productPatchSchema>;

// Counter operations (design handoff phase 8).

export const taskCheckSchema = z.object({ id: uuidSchema, done: z.boolean() });

const stockQuantity = z.number().int("Use whole numbers.").min(0, "Counts can’t go below zero.").max(9999);

export const stockCountSchema = z.object({
  counts: z
    .array(z.object({ itemId: uuidSchema, counted: stockQuantity }))
    .min(1, "Count at least one item.")
    .max(100)
    .refine((list) => new Set(list.map((c) => c.itemId)).size === list.length, "Each item once."),
  reason: z.enum(["waste", "unrecorded", "delivery"], { message: "Pick why the count is different." }),
});

export const stockDeliverySchema = z.object({
  items: z
    .array(z.object({ itemId: uuidSchema, quantity: stockQuantity }))
    .min(1, "Add at least one item.")
    .max(100)
    .refine((list) => new Set(list.map((c) => c.itemId)).size === list.length, "Each item once."),
  note: z.enum(["supplier", "next", "extra"]).nullish(),
});

const cents = z.number().int().min(1, "Enter a price above zero.").max(100000).nullable();

/** PainelFidelidade, PtPublish. */
export const programRuleSchema = z.object({
  name: z.string().trim().min(1, "Add a name for the card.").max(40, "Keep the name under 41 characters."),
  reward: z.string().trim().min(1, "Say what the reward is.").max(60, "Keep the reward under 61 characters."),
  stampsRequired: z
    .number()
    .int("Use whole stamps.")
    .min(2, "A card needs at least 2 stamps.")
    .max(30, "Keep it to 30 stamps or fewer."),
  color: z.enum(PROGRAM_COLORS, { message: "Pick a colour." }),
  avgPriceCents: cents,
  rewardPriceCents: cents,
});

/** PtTask (managers). Notes are handover notes shown on the counter's Tasks tab. */
export const newTaskSchema = z.object({
  kind: z.enum(["task", "note"]).default("task"),
  title: z.string().trim().min(2, "Say what needs doing.").max(120, "Keep it under 120 characters."),
  detail: z.string().trim().max(500).default(""),
  repeat: z.enum(["once", "opening", "closing", "weekly"]).default("once"),
  dueAt: z.iso.datetime({ offset: true }).nullish(),
  assigneeId: z.uuid().nullish(),
  link: z.enum(["stock"]).nullish(),
});

export const stockOrderSchema = z.object({
  items: z
    .array(z.object({ itemId: z.uuid(), quantity: z.number().int().min(1).max(9999) }))
    .min(1, "Nothing to order.")
    .max(100),
});

export const staffInviteSchema = z.object({
  email: emailSchema,
  role: z.enum(["barista", "manager"], { message: "Pick a role." }),
});

export const acceptInviteSchema = z.object({
  token: resetTokenSchema,
  name: z.string({ message: "Add your name." }).trim().min(1, "Add your name.").max(60, "Keep it under 60 characters."),
  password: newPasswordSchema,
});

export const staffAccessSchema = z.object({ active: z.boolean() });

export const campaignSchema = z.object({
  title: z.string().trim().min(1, "Write a title and a message.").max(40, "Keep the title to 40 characters."),
  body: z.string().trim().min(1, "Write a title and a message.").max(120, "Keep the message to 120 characters."),
  audience: z.enum(["everyone", "close", "away", "reward"]),
  channels: z
    .array(z.enum(["app", "wallet"]))
    .min(1, "Pick at least one place to send it.")
    .max(2)
    .transform((list) => [...new Set(list)]),
  /** Café time. Missing: now. */
  later: z
    .object({
      day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a day."),
      time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time."),
    })
    .nullish()
    .transform((value) => value ?? null),
});

export const campaignPatchSchema = z.object({ status: z.literal("cancelled") });

export const automaticSchema = z.object({
  key: z.enum(["one_to_go", "reward_ready", "missed_you", "birthday"]),
  enabled: z.boolean(),
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time.");

/** PainelAjustes. Amounts arrive in cents; the form turns "0.90" into 90. */
export const settingsSchema = z
  .object({
    shopName: z.string().trim().min(1, "Add the shop name.").max(80, "Keep it under 80 characters."),
    address: z.string().trim().max(200, "Keep it under 200 characters."),
    opensAt: hhmm,
    closesAt: hhmm,
    rewardCostCents: z.number().int().min(0).max(10_000, "Enter an amount, like 0.90.").nullable(),
    weekly: z.number().int().min(0, "Use a number from 0 to 7.").max(7, "Use a number from 0 to 7."),
    quietFrom: hhmm,
    quietUntil: hhmm,
  })
  .refine((v) => v.closesAt > v.opensAt, { message: "Closing must be after opening.", path: ["closesAt"] });

/** "Add a shift" on PainelEquipe. Café time; the server turns it into instants. */
export const shiftSchema = z
  .object({
    staffId: z.uuid({ message: "Pick someone." }),
    day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a day."),
    starts: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time."),
    ends: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time."),
  })
  .refine((v) => v.ends > v.starts, { message: "The shift must end after it starts.", path: ["ends"] });

// Time clock (docs/clock-in-requirements.md, CLK-API).

export const punchKindSchema = z.enum(["clock_in", "break_start", "break_end", "clock_out"], {
  message: "Pick clock in, break or clock out.",
});

/** One tap. The location is optional: without it the punch is still recorded (CLK-RF-06). */
export const punchSchema = z
  .object({
    kind: punchKindSchema,
    latitude: z.number().min(-90).max(90).nullish(),
    longitude: z.number().min(-180).max(180).nullish(),
    accuracy: z.number().min(0).max(100_000).nullish(),
    deviceAt: z.iso.datetime({ offset: true }).nullish(),
    breakMinutes: z.union([z.literal(15), z.literal(30)]).nullish(),
  })
  .refine((v) => (v.latitude == null) === (v.longitude == null), {
    message: "Send both latitude and longitude, or neither.",
    path: ["latitude"],
  });

/** A period for the rota and timesheets: up to 62 days. */
export const periodQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true, message: "Use a full date and time." }),
    to: z.iso.datetime({ offset: true, message: "Use a full date and time." }),
    staffId: z.uuid().optional(),
  })
  .refine((v) => Date.parse(v.to) > Date.parse(v.from), { message: "The end must be after the start.", path: ["to"] })
  .refine((v) => Date.parse(v.to) - Date.parse(v.from) <= 62 * 86_400_000, {
    message: "Pick up to 62 days.",
    path: ["to"],
  });

const fixReason = z
  .string({ message: "Say why, in a few words." })
  .trim()
  .min(3, "Say why, in a few words.")
  .max(200, "Keep it under 200 characters.");

/** A manager's fix to the clock (CLK-RF-10). */
export const punchFixSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("add"),
    staffId: z.uuid({ message: "Pick someone." }),
    kind: punchKindSchema,
    at: z.iso.datetime({ offset: true, message: "Pick a day and time." }),
    reason: fixReason,
  }),
  z.object({
    action: z.literal("change"),
    punchId: z.uuid(),
    at: z.iso.datetime({ offset: true, message: "Pick a day and time." }),
    reason: fixReason,
  }),
  z.object({ action: z.literal("remove"), punchId: z.uuid(), reason: fixReason }),
]);

/** Where the shop is, for "at the shop" (owner). Both coordinates or neither. */
export const shopLocationSchema = z
  .object({
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    radiusM: z.number().int().min(50, "Use 50 to 1000 metres.").max(1000, "Use 50 to 1000 metres."),
  })
  .refine((v) => (v.latitude === null) === (v.longitude === null), {
    message: "Add both latitude and longitude, or neither.",
    path: ["latitude"],
  });

/** Toast POS link (owner). A Toast GUID, or null to unlink. */
export const toastLinkSchema = z.object({
  staffId: z.uuid({ message: "Pick someone." }),
  employeeGuid: z
    .string()
    .regex(/^[0-9a-f-]{36}$/i, "That isn’t a Toast employee.")
    .nullable(),
});

/** My clock log: a period, or everything when both are left out (the PDF download). */
export const myPunchesQuerySchema = z
  .object({
    from: z.iso.datetime({ offset: true, message: "Use a full date and time." }).optional(),
    to: z.iso.datetime({ offset: true, message: "Use a full date and time." }).optional(),
  })
  .refine((v) => (v.from === undefined) === (v.to === undefined), {
    message: "Send both dates, or neither.",
    path: ["to"],
  });
