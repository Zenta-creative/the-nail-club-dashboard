import { useSyncExternalStore } from "react";

/* ------------------------------------------------------------------ types */

export type PayMethod = "cash" | "bank";
export type ApptStatus = "gepland" | "voltooid" | "no-show" | "geannuleerd";
export type Channel = "WhatsApp" | "Instagram DM" | "Messenger" | "Telefoon" | "Walk-in" | "Anders";

export interface Service {
  id: string;
  name: string;
  category: string;
  price: number; // SRD
  duration: number; // minuten
  active: boolean;
}

export interface Client {
  id: string;
  name: string;
  phone: string;
  birthday: string; // YYYY-MM-DD of ""
  notes: string; // voorkeuren, allergieën, vormen, kleuren
  createdAt: string;
}

export interface Staff {
  id: string;
  name: string;
  commissionPct: number; // 0–100
  active: boolean;
}

export interface Appointment {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  clientId: string;
  serviceIds: string[];
  staffId: string;
  price: number;
  status: ApptStatus;
  channel: Channel;
  notes: string;
  saleId?: string;
}

export interface Sale {
  id: string;
  date: string;
  description: string;
  category: "Behandeling" | "Productverkoop" | "Overig";
  amount: number;
  method: PayMethod;
  clientId?: string;
  staffId?: string;
  appointmentId?: string;
}

export const EXPENSE_CATEGORIES = [
  "Huur",
  "Producten & materiaal",
  "Elektra & water",
  "Internet & telefoon",
  "Marketing",
  "Salaris & commissie",
  "Apparatuur",
  "Belasting & vergunningen",
  "Overig",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Expense {
  id: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  method: PayMethod;
  fixed: boolean; // vaste maandlast
}

export interface StockItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  qty: number;
  minQty: number;
  costPrice: number;
  supplier: string;
}

export interface Settings {
  salonName: string;
  ownerName: string;
  lastBackupAt: string | null;
  createdAt: string;
}

export interface Data {
  version: 1;
  settings: Settings;
  services: Service[];
  clients: Client[];
  staff: Staff[];
  appointments: Appointment[];
  sales: Sale[];
  expenses: Expense[];
  stock: StockItem[];
}

/* ------------------------------------------------------------------ setup */

const KEY = "nailclub-dashboard-v1";

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function empty(): Data {
  const now = new Date().toISOString();
  return {
    version: 1,
    settings: { salonName: "The Nail Club", ownerName: "", lastBackupAt: null, createdAt: now },
    services: [],
    clients: [],
    // De eigenaresse zelf, zodat afspraken direct aan iemand gekoppeld kunnen worden.
    staff: [{ id: "eigenaresse", name: "Eigenaresse", commissionPct: 0, active: true }],
    appointments: [],
    sales: [],
    expenses: [],
    stock: [],
  };
}

function load(): Data {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const parsed = JSON.parse(raw);
    return validate(parsed) ? { ...empty(), ...parsed } : empty();
  } catch {
    return empty();
  }
}

export function validate(d: unknown): d is Data {
  if (!d || typeof d !== "object") return false;
  const o = d as Record<string, unknown>;
  return (
    o.version === 1 &&
    typeof o.settings === "object" &&
    ["services", "clients", "staff", "appointments", "sales", "expenses", "stock"].every((k) =>
      Array.isArray(o[k]),
    )
  );
}

let state: Data = load();
let saveError = false;
const listeners = new Set<() => void>();

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveError = false;
  } catch {
    saveError = true;
  }
}

export function update(fn: (d: Data) => Data) {
  state = fn(state);
  persist();
  listeners.forEach((l) => l());
}

export function replaceAll(d: Data) {
  update(() => d);
}

export function resetAll() {
  update(() => empty());
}

export const hasSaveError = () => saveError;

export function useData(): Data {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

// Vraag de browser om de opslag niet automatisch op te ruimen.
try {
  navigator.storage?.persist?.();
} catch {
  /* niet ondersteund */
}

/* ------------------------------------------------------------- generic CRUD */

type ListKey = "services" | "clients" | "staff" | "appointments" | "sales" | "expenses" | "stock";

export function upsert<K extends ListKey>(key: K, item: Data[K][number]) {
  update((d) => {
    const list = d[key] as Array<{ id: string }>;
    const exists = list.some((x) => x.id === (item as { id: string }).id);
    const next = exists
      ? list.map((x) => (x.id === (item as { id: string }).id ? item : x))
      : [...list, item];
    return { ...d, [key]: next };
  });
}

export function remove<K extends ListKey>(key: K, id: string) {
  update((d) => {
    let next: Data = { ...d, [key]: (d[key] as Array<{ id: string }>).filter((x) => x.id !== id) };
    // Een verkoop die bij een afspraak hoort: koppeling losmaken.
    if (key === "sales") {
      next = {
        ...next,
        appointments: next.appointments.map((a) =>
          a.saleId === id ? { ...a, saleId: undefined, status: "gepland" } : a,
        ),
      };
    }
    return next;
  });
}

export function updateSettings(patch: Partial<Settings>) {
  update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
}

/** Rekent een afspraak af: maakt een verkoop en zet de afspraak op voltooid. */
export function checkout(appt: Appointment, amount: number, method: PayMethod, description: string) {
  const saleId = uid();
  update((d) => ({
    ...d,
    sales: [
      ...d.sales,
      {
        id: saleId,
        date: appt.date,
        description,
        category: "Behandeling",
        amount,
        method,
        clientId: appt.clientId || undefined,
        staffId: appt.staffId || undefined,
        appointmentId: appt.id,
      },
    ],
    appointments: d.appointments.map((a) =>
      a.id === appt.id ? { ...a, status: "voltooid", saleId, price: amount } : a,
    ),
  }));
}

export function adjustStock(id: string, delta: number) {
  update((d) => ({
    ...d,
    stock: d.stock.map((s) => (s.id === id ? { ...s, qty: Math.max(0, +(s.qty + delta).toFixed(2)) } : s)),
  }));
}

/* ------------------------------------------------------------------ backup */

export function downloadBackup() {
  const stamp = new Date().toISOString().slice(0, 10);
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `nailclub-backup-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  updateSettings({ lastBackupAt: new Date().toISOString() });
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // Puntkomma + komma als decimaal: opent direct goed in Nederlandstalige Excel.
  const body = rows
    .map((r) => r.map((v) => (typeof v === "number" ? v.toFixed(2).replace(".", ",") : esc(v))).join(";"))
    .join("\r\n");
  const blob = new Blob(["﻿" + body], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
