import "server-only";
import { JWT } from "google-auth-library";
import { SignJWT, importPKCS8 } from "jose";
import { env, multiline } from "../env";
import { type WalletMember, type WalletProvider, googleConfigured, passValue } from "./index";

// Google Wallet loyalty pass (spec §4.4, "Passe Google"). REST + a signed save URL; no SDK.

const API = "https://walletobjects.googleapis.com/walletobjects/v1";

function ids(memberId?: string) {
  const issuer = env().GOOGLE_WALLET_ISSUER_ID!;
  return {
    classId: `${issuer}.reading_room_loyalty`,
    objectId: memberId ? `${issuer}.${memberId.replace(/-/g, "_")}` : "",
  };
}

function client() {
  const config = env();
  return new JWT({
    email: config.GOOGLE_WALLET_CLIENT_EMAIL,
    key: multiline(config.GOOGLE_WALLET_PRIVATE_KEY),
    scopes: ["https://www.googleapis.com/auth/wallet_object.issuer"],
  });
}

function loyaltyObject(member: WalletMember) {
  const { classId, objectId } = ids(member.id);
  const [first, second, ...others] = member.programs;
  return {
    id: objectId,
    classId,
    state: "ACTIVE",
    accountId: member.id,
    accountName: member.first_name ?? "Roots member",
    barcode: { type: "QR_CODE", value: member.member_code, alternateText: "Show this at the counter" },
    ...(first ? { loyaltyPoints: { label: first.name, balance: { string: passValue(first) } } } : {}),
    ...(second ? { secondaryLoyaltyPoints: { label: second.name, balance: { string: passValue(second) } } } : {}),
    textModulesData: others.map((program) => ({
      id: program.id,
      header: program.name,
      body: passValue(program),
    })),
  };
}

/** Creates the class (UNDER_REVIEW) the first time. */
async function ensureClass() {
  const { classId } = ids();
  const config = env();
  const jwt = client();
  try {
    await jwt.request({ url: `${API}/loyaltyClass/${classId}`, method: "GET" });
  } catch (error) {
    if ((error as { status?: number }).status !== 404) throw error;
    await jwt.request({
      url: `${API}/loyaltyClass`,
      method: "POST",
      data: {
        id: classId,
        issuerName: config.CAFE_NAME,
        programName: `${config.CAFE_NAME} stamps`,
        reviewStatus: "UNDER_REVIEW",
        hexBackgroundColor: "#653870",
        ...(config.GOOGLE_WALLET_LOGO_URL
          ? { programLogo: { sourceUri: { uri: config.GOOGLE_WALLET_LOGO_URL } } }
          : {}),
      },
    });
  }
}

/** API-W3: a save-to-wallet URL signed RS256, valid for one hour. */
export async function googleSaveUrl(member: WalletMember): Promise<string> {
  const config = env();
  await ensureClass();
  const key = await importPKCS8(multiline(config.GOOGLE_WALLET_PRIVATE_KEY)!, "RS256");
  const token = await new SignJWT({
    origins: config.GOOGLE_WALLET_ORIGIN ? [config.GOOGLE_WALLET_ORIGIN] : [],
    typ: "savetowallet",
    payload: { loyaltyObjects: [loyaltyObject(member)] },
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(config.GOOGLE_WALLET_CLIENT_EMAIL!)
    .setAudience("google")
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(key);
  return `https://pay.google.com/gp/v/save/${token}`;
}

export const googleProvider: WalletProvider = {
  name: "google",
  available: googleConfigured,
  async sync(member) {
    const { objectId } = ids(member.id);
    try {
      await client().request({ url: `${API}/loyaltyObject/${objectId}`, method: "PATCH", data: loyaltyObject(member) });
    } catch (error) {
      // Not saved to Google Wallet yet: nothing to update.
      if ((error as { status?: number }).status === 404) return;
      throw error;
    }
  },
};
