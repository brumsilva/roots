import "server-only";
import { readFile } from "node:fs/promises";
import http2 from "node:http2";
import { SignJWT, importPKCS8 } from "jose";
import { env, multiline } from "./env";

// APNs over HTTP/2 with a provider token (ES256). Inert without the key (spec §4.4).

type ApnsConfig = { keyId: string; teamId: string; environment: "sandbox" | "production" };

export function apnsConfig(): ApnsConfig | null {
  const config = env();
  const hasKey = Boolean(config.APPLE_APNS_PRIVATE_KEY || config.APPLE_APNS_KEY_PATH);
  if (!hasKey || !config.APPLE_APNS_KEY_ID || !config.APPLE_TEAM_ID) return null;
  return { keyId: config.APPLE_APNS_KEY_ID, teamId: config.APPLE_TEAM_ID, environment: config.APNS_ENVIRONMENT };
}

let cachedToken: { value: string; keyId: string; expiresAt: number } | undefined;

async function providerToken(config: ApnsConfig): Promise<string> {
  // Apple accepts a token for up to an hour and rejects refreshing more than every 20 minutes.
  if (cachedToken && cachedToken.keyId === config.keyId && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value;
  }
  const { APPLE_APNS_PRIVATE_KEY, APPLE_APNS_KEY_PATH } = env();
  const pem = multiline(APPLE_APNS_PRIVATE_KEY) ?? (await readFile(APPLE_APNS_KEY_PATH!, "utf8"));
  const key = await importPKCS8(pem, "ES256");
  const value = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: config.keyId })
    .setIssuer(config.teamId)
    .setIssuedAt()
    .sign(key);
  cachedToken = { value, keyId: config.keyId, expiresAt: Date.now() + 50 * 60 * 1000 };
  return value;
}

export type ApnsRequest = {
  deviceToken: string;
  topic: string;
  pushType: "alert" | "background";
  payload: Record<string, unknown>;
};

export type ApnsResult = { deviceToken: string; status: number; reason?: string };

const HOSTS = {
  production: "https://api.push.apple.com",
  sandbox: "https://api.sandbox.push.apple.com",
} as const;

/** Sends a batch over one HTTP/2 connection. Never throws for a single device's failure. */
export async function sendApns(requests: ApnsRequest[], environment?: "sandbox" | "production"): Promise<ApnsResult[]> {
  const config = apnsConfig();
  if (!config || requests.length === 0) return [];
  const token = await providerToken(config);
  const session = http2.connect(HOSTS[environment ?? config.environment]);
  session.on("error", (error) => console.error("[apns] session error", error.message));

  try {
    return await Promise.all(
      requests.map(
        (request) =>
          new Promise<ApnsResult>((resolve) => {
            const stream = session.request({
              ":method": "POST",
              ":path": `/3/device/${request.deviceToken}`,
              authorization: `bearer ${token}`,
              "apns-topic": request.topic,
              "apns-push-type": request.pushType,
              "apns-priority": request.pushType === "background" ? "5" : "10",
            });
            let status = 0;
            let body = "";
            stream.setEncoding("utf8");
            stream.on("response", (headers) => {
              status = Number(headers[":status"]);
            });
            stream.on("data", (chunk: string) => {
              body += chunk;
            });
            stream.on("end", () => {
              let reason: string | undefined;
              try {
                reason = body ? (JSON.parse(body) as { reason?: string }).reason : undefined;
              } catch {
                reason = undefined;
              }
              resolve({ deviceToken: request.deviceToken, status, reason });
            });
            stream.on("error", (error) =>
              resolve({ deviceToken: request.deviceToken, status: 0, reason: error.message }),
            );
            stream.end(JSON.stringify(request.payload));
          }),
      ),
    );
  } finally {
    session.close();
  }
}
