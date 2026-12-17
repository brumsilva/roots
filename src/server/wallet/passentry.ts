import "server-only";
import { env } from "../env";
import { type WalletMember, type WalletProvider, appleConfigured, passEntryConfigured } from "./index";

// PassEntry hosted passes: the fallback when Apple certificates aren't configured.
// It only knows the coffee stamps field (PASSENTRY_FIELD_STAMPS), as in the spec.
//
// UNVERIFIED: the endpoints below follow PassEntry's public REST API as we understand it
// (passes created from a template and addressed by an external id). Check them against the
// account's API docs before turning PassEntry on in production.

const API = "https://api.passentry.com/api/v1";

function headers() {
  return {
    Authorization: `Bearer ${env().PASSENTRY_API_KEY}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
}

function passData(member: WalletMember) {
  const coffee = member.programs.find((program) => program.id === "coffee");
  const field = env().PASSENTRY_FIELD_STAMPS ?? "stamps";
  return {
    pass: {
      [field]: { value: coffee ? String(coffee.progress) : "0" },
      barcode: { enabled: true, type: "qr", value: member.member_code },
    },
  };
}

/** API-W2 with PassEntry: returns the hosted pass URL, creating the pass on first use. */
export async function passEntryUrl(member: WalletMember): Promise<string> {
  const template = env().PASSENTRY_TEMPLATE_ID!;
  const existing = await fetch(`${API}/passes/${encodeURIComponent(member.id)}?extId=true`, {
    headers: headers(),
    cache: "no-store",
  });
  if (existing.ok) {
    const body = (await existing.json()) as { data?: { attributes?: { downloadUrl?: string } } };
    const url = body.data?.attributes?.downloadUrl;
    if (url) return url;
  }
  const created = await fetch(
    `${API}/passes?passTemplate=${encodeURIComponent(template)}&extId=${encodeURIComponent(member.id)}`,
    { method: "POST", headers: headers(), body: JSON.stringify(passData(member)), cache: "no-store" },
  );
  if (!created.ok) throw new Error(`PassEntry create failed: ${created.status}`);
  const body = (await created.json()) as { data?: { attributes?: { downloadUrl?: string } } };
  const url = body.data?.attributes?.downloadUrl;
  if (!url) throw new Error("PassEntry returned no download URL");
  return url;
}

export const passEntryProvider: WalletProvider = {
  name: "passentry",
  available: () => passEntryConfigured() && !appleConfigured(),
  async sync(member) {
    const response = await fetch(`${API}/passes/${encodeURIComponent(member.id)}?extId=true`, {
      method: "PATCH",
      headers: headers(),
      body: JSON.stringify(passData(member)),
      cache: "no-store",
    });
    if (response.status === 404) return;
    if (!response.ok) throw new Error(`PassEntry update failed: ${response.status}`);
  },
};
