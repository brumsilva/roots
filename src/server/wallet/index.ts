import "server-only";
import type { ProgramBalance, WalletStatus } from "@/lib/types";
import { apnsConfig } from "../apns";
import { type Db, pool, queryOne } from "../db";
import { env } from "../env";
import { MEMBER_COLUMNS, type MemberRow, buildMember } from "../loyalty/members";

/** What every Wallet provider needs to render a pass. */
export type WalletMember = {
  id: string;
  member_code: string;
  location_opt_in: boolean;
  first_name: string | null;
  programs: ProgramBalance[];
};

export interface WalletProvider {
  readonly name: string;
  available(): boolean;
  /** Pushes the member's current balances to passes already saved. Throws to trigger a retry. */
  sync(member: WalletMember): Promise<void>;
}

export function appleConfigured(): boolean {
  const c = env();
  return Boolean(
    c.APPLE_PASS_TYPE_ID &&
    c.APPLE_TEAM_ID &&
    c.APPLE_SIGNER_CERT_PATH &&
    c.APPLE_SIGNER_KEY_PATH &&
    c.APPLE_WWDR_CERT_PATH,
  );
}

export function passEntryConfigured(): boolean {
  const c = env();
  return Boolean(c.PASSENTRY_API_KEY && c.PASSENTRY_TEMPLATE_ID);
}

export function googleConfigured(): boolean {
  const c = env();
  return Boolean(c.GOOGLE_WALLET_ISSUER_ID && c.GOOGLE_WALLET_CLIENT_EMAIL && c.GOOGLE_WALLET_PRIVATE_KEY);
}

/** API-W1. Everything is false until the environment is configured. */
export function walletAvailability(): WalletStatus {
  const apple = appleConfigured();
  return { apple, appleHosted: !apple && passEntryConfigured(), google: googleConfigured() };
}

export async function loadWalletMember(memberId: string, db: Db = pool()): Promise<WalletMember | null> {
  const row = await queryOne<MemberRow & { first_name: string | null }>(
    `SELECT ${MEMBER_COLUMNS}, a.first_name
       FROM members m
       LEFT JOIN customer_accounts a ON a.id = m.account_id
      WHERE m.id = $1 AND m.closed_at IS NULL`,
    [memberId],
    db,
  );
  if (!row) return null;
  const member = await buildMember(row, db);
  return {
    id: member.id,
    member_code: member.member_code,
    location_opt_in: member.location_opt_in,
    first_name: row.first_name,
    programs: member.programs,
  };
}

/** "3 ready" or "7 of 10" (spec §4.4). */
export const passValue = (program: ProgramBalance) =>
  program.ready > 0 ? `${program.ready} ready` : `${program.progress} of ${program.stampsRequired}`;

export async function defaultProviders(): Promise<WalletProvider[]> {
  const [{ appleProvider }, { googleProvider }, { passEntryProvider }] = await Promise.all([
    import("./apple-web-service"),
    import("./google"),
    import("./passentry"),
  ]);
  return [appleProvider, googleProvider, passEntryProvider];
}

export function appleUpdatesAvailable() {
  return appleConfigured() && apnsConfig() !== null;
}
