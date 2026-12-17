// Response types shared by the API and the web client (spec §4.5).
// Field names follow the HTTP contract, which the iOS app also decodes (AG-06).

export type StaffRole = "owner" | "manager" | "barista";
export const STAFF_ROLES = ["owner", "manager", "barista"] as const satisfies readonly StaffRole[];
export const MANAGERS = ["owner", "manager"] as const satisfies readonly StaffRole[];

export type LoyaltyEventType = "purchase" | "redemption" | "adjustment";

export const GENDERS = ["female", "male", "non_binary", "prefer_not_to_say", "self_described"] as const;
export type Gender = (typeof GENDERS)[number];

export const PROGRAM_COLORS = ["berry", "peach", "blush"] as const;
export type ProgramColor = (typeof PROGRAM_COLORS)[number];

export type Program = {
  id: string;
  name: string;
  itemName: string;
  reward: string;
  stampsRequired: number;
  /** The card colour the owner picked on PainelFidelidade (added, AG-06). */
  color?: ProgramColor;
};

/** PainelFidelidade: the current rule plus what the editor needs. */
export type ProgramRule = Program & {
  color: ProgramColor;
  avgPriceCents: number | null;
  rewardPriceCents: number | null;
  /** Customers with a card started on this program right now. */
  started: number;
  publishedAt: string;
  publishedBy: string | null;
};

export type ProgramBalance = Program & {
  balance: number;
  /** Rewards ready to claim: floor(max(0, balance) / stampsRequired). */
  ready: number;
  /** Stamps on the card being filled: max(0, balance) % stampsRequired. */
  progress: number;
  redeemed: number;
};

export type ProgramChange = ProgramBalance & { previousBalance: number; added: number };

export type Member = {
  id: string;
  member_code: string;
  created_at: string;
  location_opt_in: boolean;
  marketing_opt_in: boolean;
  /** Pushes about new stamps and rewards (the "My card" switch). Added for the web, AG-06. */
  card_push_opt_in?: boolean;
  /** Coffee balance, for legacy clients. */
  balance: number;
  /** Coffee stamps per reward, for legacy clients. */
  rewardStamps: number;
  programs: ProgramBalance[];
};

export type CustomerProfile = {
  id: string;
  first_name: string;
  last_name: string;
  gender: Gender | null;
  email: string;
  phone: string;
  created_at: string;
  member: Member;
};

/** What the counter sees (INV-13): first name and last initial, never the email. */
export type StaffMemberView = Member & {
  first_name: string | null;
  last_initial: string | null;
};

export type CustomerEvent = {
  id: string;
  event_type: LoyaltyEventType;
  stamps_delta: number;
  note: string | null;
  created_at: string;
  program_id: string;
  /** First name of the team member who served, if known (INV-13). */
  staff_name: string | null;
  /** That card's balance right after this event (added for the History screen, AG-06). */
  balance_after?: number;
};

export type Promotion = {
  id: string;
  title: string;
  message: string;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
  created_at: string;
  /** Photo of the product the offer is about, when there is one (design handoff). */
  image_url?: string | null;
  // Offer rules (PainelPromocao), added for the web (AG-06). Days are ISO weekdays, times Dublin "HH:MM".
  kind?: OfferKind;
  program_ids?: string[];
  days?: number[];
  start_time?: string | null;
  end_time?: string | null;
  daily_limit?: number | null;
  multiplier?: number;
};

export const OFFER_KINDS = ["stamps", "price", "extra", "message"] as const;
export type OfferKind = (typeof OFFER_KINDS)[number];

export type PurchaseResult = {
  programs: ProgramChange[];
  filled: string[];
  // The fields below describe coffee, for legacy clients.
  balance: number;
  rewardStamps: number;
  awarded: number;
  rewardReady: boolean;
  rewardUnlocked: boolean;
};

export type RedeemResult = {
  programs: ProgramBalance[];
  program: ProgramBalance;
  balance: number;
  rewardStamps: number;
  message: string;
};

export type AdjustResult = {
  programs: ProgramBalance[];
  balance: number;
  rewardStamps: number;
};

export type DashboardEvent = {
  id: string;
  member_id: string;
  first_name: string | null;
  last_initial: string | null;
  staff_name: string | null;
  event_type: LoyaltyEventType;
  program_id: string;
  stamps_delta: number;
  created_at: string;
};

export type Dashboard = {
  summary: {
    customers: number;
    newThisWeek: number;
    stampsToday: number;
    visitsToday: number;
    rewardsToday: number;
    rewardsReady: number;
    rewardsLast30Days: number;
    /** null when REWARD_UNIT_COST_EUR isn't set. */
    rewardCostLast30DaysEur: number | null;
  };
  recent: DashboardEvent[];
  stampsPerDay: { date: string; stamps: number }[];
  programs: Program[];
};

export const CUSTOMER_FILTERS = ["all", "regulars", "new", "close", "away"] as const;
export type CustomerFilter = (typeof CUSTOMER_FILTERS)[number];

export type CustomerListItem = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  visits: number;
  last_visit: string | null;
  created_at: string;
  /** "Gets offers" on PainelClientes (added, AG-06). */
  marketing_opt_in?: boolean;
  programs: ProgramBalance[];
};

export type CustomerDetail = {
  member: Member;
  account: { first_name: string; last_name: string; email: string; phone: string };
  history: CustomerEvent[];
  wallet: "Apple" | null;
};

export type CustomerDataExport = {
  exportedAt: string;
  account: {
    first_name: string;
    last_name: string;
    gender: Gender | null;
    email: string;
    phone: string;
    created_at: string;
    member_code: string;
  };
  choices: { marketingOptIn: boolean; locationOptIn: boolean; cardPushOptIn?: boolean };
  cards: ProgramBalance[];
  history: CustomerEvent[];
};

export type WalletStatus = { apple: boolean; appleHosted: boolean; google: boolean };

export type ApiErrorBody = { error: string; field?: string; code?: string };

export const ALLERGENS = [
  "gluten",
  "milk",
  "eggs",
  "nuts",
  "peanuts",
  "soya",
  "sesame",
  "fish",
  "crustaceans",
  "molluscs",
  "celery",
  "mustard",
  "sulphites",
  "lupin",
] as const;
export type Allergen = (typeof ALLERGENS)[number];

export type Product = {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  description: string;
  priceCents: number;
  /** The card it earns a stamp on, or null. */
  programId: string | null;
  imageUrl: string | null;
  photoAlt: string | null;
  onMenu: boolean;
  soldOut: boolean;
  /** Empty means "not confirmed yet: ask the team". */
  allergens: Allergen[];
  updatedAt: string;
  updatedBy: string | null;
};
