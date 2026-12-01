/**
 * Automatische online back-up.
 * Na een wijziging wacht hij 2 minuten (zodat een reeks wijzigingen één upload wordt),
 * en hij uploadt hoogstens eens per 10 minuten. Dat is maximaal ±150 uploads per dag,
 * ruim binnen de 1.000 gratis schrijfacties per dag van Cloudflare KV.
 */
import { useSyncExternalStore } from "react";
import { getData, subscribe } from "./store";
import { getCloud, pushBackup } from "./cloud";

const DEBOUNCE_MS = 2 * 60 * 1000;
const MIN_INTERVAL_MS = 10 * 60 * 1000;
const META_KEY = "nailclub-cloud-meta-v1"; // { lastAt, dirty }

type Status = { lastAt: string | null; dirty: boolean; busy: boolean; error: string | null };

function readMeta(): Pick<Status, "lastAt" | "dirty"> {
  try {
    const m = JSON.parse(localStorage.getItem(META_KEY) || "{}");
    return { lastAt: m.lastAt ?? null, dirty: !!m.dirty };
  } catch {
    return { lastAt: null, dirty: false };
  }
}

let status: Status = { ...readMeta(), busy: false, error: null };
const listeners = new Set<() => void>();
const set = (patch: Partial<Status>) => {
  status = { ...status, ...patch };
  try {
    localStorage.setItem(META_KEY, JSON.stringify({ lastAt: status.lastAt, dirty: status.dirty }));
  } catch {
    /* opslag vol */
  }
  listeners.forEach((l) => l());
};

export const useCloudStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );

let timer: ReturnType<typeof setTimeout> | null = null;

/** Nu meteen uploaden (knop "Nu back-uppen"). */
export async function backupNow() {
  if (!getCloud()) throw new Error("Online back-up is niet gekoppeld.");
  if (timer) clearTimeout(timer);
  timer = null;
  set({ busy: true });
  try {
    const at = await pushBackup(getData());
    set({ busy: false, lastAt: at, dirty: false, error: null });
    return at;
  } catch (e) {
    set({ busy: false, error: (e as Error).message });
    throw e;
  }
}

function schedule() {
  if (!getCloud()) return;
  const since = status.lastAt ? Date.now() - new Date(status.lastAt).getTime() : Infinity;
  const wait = Math.max(DEBOUNCE_MS, MIN_INTERVAL_MS - since);
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    backupNow().catch(() => {
      // Mislukt (bv. geen internet): over 10 minuten opnieuw proberen.
      timer = setTimeout(schedule, MIN_INTERVAL_MS);
    });
  }, wait);
}

/** Start bij het openen van het dashboard. */
export function startAutoBackup() {
  subscribe(() => {
    if (!getCloud()) return;
    if (!status.dirty) set({ dirty: true });
    schedule();
  });
  // Openstaande wijzigingen van de vorige keer: kort na openen uploaden.
  if (getCloud() && status.dirty) {
    timer = setTimeout(() => backupNow().catch(() => schedule()), 15_000);
  }
}

export function markCloudConnected() {
  set({ error: null });
}

/** Tijdstip van de laatste geslaagde online back-up (of null). */
export const cloudLastAt = () => (getCloud() ? status.lastAt : null);
