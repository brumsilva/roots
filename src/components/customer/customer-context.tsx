"use client";

import { useRouter } from "next/navigation";
import { useOffline } from "next/offline";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api-client";
import type { CustomerProfile, ProgramBalance, Promotion } from "@/lib/types";

/** UI-02: last balances seen on this device. Cleared on sign-out. */
export const BALANCES_KEY = "roots:balances";
const SNAPSHOT_KEY = "roots:profile";
const SLOW_POLL = 15_000; // UI-01
const FAST_POLL = 3_000; // with the QR open (03-animacoes.md)
const FAST_FOR = 3 * 60_000;

export type Celebration = { program: ProgramBalance; added: number; filled: boolean };

type CustomerState = {
  profile: CustomerProfile;
  promotions: Promotion[];
  /** When the profile was last fetched; shown while offline. Empty until the first sync. */
  updatedAt: string;
  offline: boolean;
  refresh: () => Promise<void>;
  setProfile: (profile: CustomerProfile) => void;
  /** The Card screen asks for quick checks so a new stamp shows within seconds. */
  watchClosely: (on: boolean) => void;
  celebrations: Celebration[];
  dismissCelebration: () => void;
  signOut: () => Promise<void>;
};

const Context = createContext<CustomerState | null>(null);

export function useCustomer(): CustomerState {
  const value = useContext(Context);
  if (!value) throw new Error("useCustomer must be used inside <CustomerProvider>");
  return value;
}

type Snapshot = Record<string, number>;

function readSnapshot(): Snapshot | null {
  try {
    const raw = localStorage.getItem(BALANCES_KEY);
    return raw ? (JSON.parse(raw) as Snapshot) : null;
  } catch {
    return null;
  }
}

/** Celebrate in the order coffee, bowl, sandwich (03-animacoes.md), only for balances that went up. */
function diff(previous: Snapshot | null, programs: ProgramBalance[]): Celebration[] {
  if (!previous) return []; // First visit: nothing to compare, so no party.
  return programs
    .filter((program) => program.balance > (previous[program.id] ?? 0))
    .map((program) => {
      const before = previous[program.id] ?? 0;
      const added = program.balance - before;
      const filled =
        Math.floor(Math.max(0, program.balance) / program.stampsRequired) >
        Math.floor(Math.max(0, before) / program.stampsRequired);
      return { program, added, filled };
    });
}

export function CustomerProvider({
  initialProfile,
  initialPromotions,
  children,
}: {
  initialProfile: CustomerProfile;
  initialPromotions: Promotion[];
  children: React.ReactNode;
}) {
  const [profile, setProfileState] = useState(initialProfile);
  const [promotions, setPromotions] = useState(initialPromotions);
  // Set on the first sync after hydration (no clock reads while rendering: Cache Components).
  const [updatedAt, setUpdatedAt] = useState("");
  const [celebrations, setCelebrations] = useState<Celebration[]>([]);
  const [fastUntil, setFastUntil] = useState(0);
  const offline = useOffline();
  const router = useRouter();
  const busy = useRef(false);

  const apply = useCallback((next: CustomerProfile) => {
    const found = diff(readSnapshot(), next.member.programs);
    if (found.length > 0) setCelebrations((current) => [...current, ...found]);
    localStorage.setItem(
      BALANCES_KEY,
      JSON.stringify(Object.fromEntries(next.member.programs.map((p) => [p.id, p.balance]))),
    );
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(next));
    setProfileState(next);
    setUpdatedAt(new Date().toISOString());
  }, []);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const [me, promos] = await Promise.all([
        api<CustomerProfile>("/api/customer/me"),
        api<{ promotions: Promotion[] }>("/api/customer/promotions"),
      ]);
      apply(me);
      setPromotions(promos.promotions);
    } catch (error) {
      // Signed out elsewhere (or the account was deleted): back to the start.
      if (error instanceof ApiError && (error.status === 401 || error.status === 404)) {
        localStorage.removeItem(BALANCES_KEY);
        router.replace("/app/start");
      }
    } finally {
      busy.current = false;
    }
  }, [apply, router]);

  // Compare the server's first answer with what this device saw last time.
  // localStorage only exists after hydration, so this can't happen during render.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncing with localStorage (an external store)
    apply(initialProfile);
  }, [apply, initialProfile]);

  useEffect(() => {
    const fast = fastUntil > Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      timer = setTimeout(
        async () => {
          if (document.visibilityState === "visible") await refresh();
          if (fastUntil && Date.now() > fastUntil) setFastUntil(0);
          else tick();
        },
        fast ? FAST_POLL : SLOW_POLL,
      );
    };
    tick();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, fastUntil]);

  const value = useMemo<CustomerState>(
    () => ({
      profile,
      promotions,
      updatedAt,
      offline,
      refresh,
      setProfile: apply,
      watchClosely: (on) => setFastUntil(on ? Date.now() + FAST_FOR : 0),
      celebrations,
      dismissCelebration: () => setCelebrations((current) => current.slice(1)),
      signOut: async () => {
        await api("/api/customer/auth/logout", { method: "POST" }).catch(() => undefined);
        localStorage.removeItem(BALANCES_KEY);
        localStorage.removeItem(SNAPSHOT_KEY);
        router.replace("/app/start");
        router.refresh();
      },
    }),
    [profile, promotions, updatedAt, offline, refresh, apply, celebrations, router],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
