import "server-only";
import { env } from "./env";

// Toast POS, read only (docs/clock-in-requirements.md §7). Toast's Labor API does not accept time
// entries from other systems, so the app is the time clock and Toast is read for two things: who
// is who (to link each person to their Toast employee) and the clock-ins made on the POS, shown
// next to the app's hours. Without the variables nothing here calls Toast.

export type ToastEmployee = { guid: string; name: string; email: string | null };
export type ToastTimeEntry = {
  guid: string;
  employeeGuid: string;
  inDate: string;
  outDate: string | null;
  /** Worked minutes, unpaid breaks taken off (Toast's regular plus overtime hours). */
  minutes: number;
};

type Fetch = typeof fetch;

export function toastConfig() {
  const { TOAST_CLIENT_ID, TOAST_CLIENT_SECRET, TOAST_API_HOSTNAME, TOAST_RESTAURANT_GUID } = env();
  if (!TOAST_CLIENT_ID || !TOAST_CLIENT_SECRET || !TOAST_RESTAURANT_GUID) return null;
  return {
    clientId: TOAST_CLIENT_ID,
    clientSecret: TOAST_CLIENT_SECRET,
    host: TOAST_API_HOSTNAME.replace(/\/$/, ""),
    restaurant: TOAST_RESTAURANT_GUID,
  };
}

const globalForToast = globalThis as typeof globalThis & { __rootsToastToken?: { value: string; expires: number } };

/** Machine-client token, kept until a minute before it expires. */
async function token(config: NonNullable<ReturnType<typeof toastConfig>>, fetcher: Fetch): Promise<string> {
  const cached = globalForToast.__rootsToastToken;
  if (cached && cached.expires > Date.now() + 60_000) return cached.value;
  const response = await fetcher(`${config.host}/authentication/v1/authentication/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clientId: config.clientId,
      clientSecret: config.clientSecret,
      userAccessType: "TOAST_MACHINE_CLIENT",
    }),
  });
  if (!response.ok) throw new Error(`Toast sign-in failed (${response.status})`);
  const body = (await response.json()) as { token?: { accessToken?: string; expiresIn?: number } };
  const value = body.token?.accessToken;
  if (!value) throw new Error("Toast sign-in returned no token");
  globalForToast.__rootsToastToken = { value, expires: Date.now() + (body.token?.expiresIn ?? 3600) * 1000 };
  return value;
}

async function get<T>(path: string, fetcher: Fetch): Promise<T> {
  const config = toastConfig();
  if (!config) throw new Error("Toast is not set up");
  const response = await fetcher(`${config.host}${path}`, {
    headers: {
      Authorization: `Bearer ${await token(config, fetcher)}`,
      "Toast-Restaurant-External-ID": config.restaurant,
    },
  });
  if (!response.ok) throw new Error(`Toast ${path.split("?")[0]} failed (${response.status})`);
  return (await response.json()) as T;
}

/** Everyone on the Toast payroll list who isn't deleted, for the link picker. */
export async function toastEmployees(fetcher: Fetch = fetch): Promise<ToastEmployee[]> {
  const rows = await get<
    { guid: string; firstName?: string; lastName?: string; chosenName?: string; email?: string; deleted?: boolean }[]
  >("/labor/v1/employees", fetcher);
  return rows
    .filter((row) => !row.deleted)
    .map((row) => ({
      guid: row.guid,
      name: [row.chosenName || row.firstName, row.lastName].filter(Boolean).join(" ") || "No name",
      email: row.email ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Toast wants "yyyy-MM-ddTHH:mm:ss.SSS+0000"; one call covers at most 30 days. */
const toastDate = (date: Date) => date.toISOString().replace("Z", "+0000");

/** Clock-ins made on the Toast POS between two instants (split into 30-day calls). */
export async function toastTimeEntries(from: Date, to: Date, fetcher: Fetch = fetch): Promise<ToastTimeEntry[]> {
  const out: ToastTimeEntry[] = [];
  for (let start = from.getTime(); start < to.getTime(); start += 30 * 86_400_000) {
    const end = Math.min(to.getTime(), start + 30 * 86_400_000);
    const rows = await get<
      {
        guid: string;
        deleted?: boolean;
        employeeReference?: { guid?: string };
        inDate: string;
        outDate?: string | null;
        regularHours?: number;
        overtimeHours?: number;
      }[]
    >(
      `/labor/v1/timeEntries?startDate=${encodeURIComponent(toastDate(new Date(start)))}&endDate=${encodeURIComponent(toastDate(new Date(end)))}`,
      fetcher,
    );
    for (const row of rows) {
      if (row.deleted || !row.employeeReference?.guid) continue;
      out.push({
        guid: row.guid,
        employeeGuid: row.employeeReference.guid,
        inDate: row.inDate,
        outDate: row.outDate ?? null,
        minutes: Math.round(((row.regularHours ?? 0) + (row.overtimeHours ?? 0)) * 60),
      });
    }
  }
  return out;
}

/** For tests: forget the cached token. */
export function resetToastToken() {
  delete globalForToast.__rootsToastToken;
}
