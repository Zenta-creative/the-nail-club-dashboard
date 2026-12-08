import { useSyncExternalStore } from "react";

/* ------------------------------------------------------------------ types */

export type PayMethod = "cash" | "bank";
export type ApptStatus = "gepland" | "voltooid" | "no-show" | "geannuleerd";
export type Channel = "WhatsApp" | "Instagram DM" | "Messenger" | "Telefoon" | "Walk-in" | "Website" | "Anders";

export interface Service {
  id: string;
  name: string;
  category: string;
  price: number; // SRD
  duration: number; // minuten, 0 = nog niet ingevuld
  active: boolean;
  /** Prijs geldt per stuk (bv. per nagel); bij een afspraak kies je het aantal. */
  perUnit?: boolean;
  /** Bovengrens bij een prijsrange (bv. 200–275). */
  priceMax?: number;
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
  /** Aantal per behandeling (alleen voor per-stuk-diensten, standaard 1). */
  serviceQty?: Record<string, number>;
  staffId: string;
  price: number;
  status: ApptStatus;
  channel: Channel;
  notes: string;
  saleId?: string;
  /** v2.3 — id van de online aanvraag op de website (voorkomt dubbel importeren) */
  webBookingId?: string;
  /** Aanbetaling (salonbeleid): wordt bij afrekenen van het totaal afgetrokken. */
  deposit?: { amount: number; method: PayMethod; date: string; saleId: string };
  /** Toeslag voor te laat komen (salonbeleid), vastgelegd bij afrekenen. */
  lateFee?: number;
  /** v2.1 — verwachte duur in minuten voor deze afspraak (hangt af van de combinatie); 0/leeg = onbekend */
  duration?: number;
  /** Aanbetaling vervallen bij annulering binnen de termijn of no-show. */
  depositForfeited?: boolean;
}

export interface Sale {
  id: string;
  date: string;
  description: string;
  category: "Behandeling" | "Aanbetaling" | "Productverkoop" | "Overig";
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
  /** Contact zoals op de prijslijst */
  whatsapp: string;
  instagram: string;
  /** Salonbeleid */
  lateFeeShort: number; // tot 15 min te laat
  lateFeeLongMin: number; // meer dan 15 min, als het schema het toelaat
  lateFeeLongMax: number;
  cancelHours: number; // aanbetaling niet terug bij annuleren binnen dit aantal uur
  messageLang: "nl" | "en";
  /** Online back-up (versleuteld) */
  cloudUrl: string;
  cloudLastAt: string | null;
  /** Salaris eigenaresse (v2.1): percentage van de behandelprijs van haar eigen klanten */
  ownerPayPct: number;
  /** Welke medewerker de eigenaresse is (haar eigen klanten) */
  ownerStaffId: string;
  /** Website-boekingen (v2.3): adres van de website en de salon-code voor de API */
  webUrl: string;
  webToken: string;
  /** v2.4 — beginsaldo kas en bank op een datum (door de eigenaresse ingevuld); null = nog niet ingesteld */
  openingBalance: { date: string; cash: number; bank: number } | null;
  /** v2.4 — maandbudget per categorie, sleutel "prive:<categorie>" of "zaak:<categorie>"; ontbreekt = geen budget */
  budgets: Record<string, number>;
}

export const DEFAULT_SETTINGS: Settings = {
  salonName: "The Nail Club",
  ownerName: "",
  lastBackupAt: null,
  createdAt: "",
  whatsapp: "+597 865 9351",
  instagram: "@thenailclub.su",
  lateFeeShort: 150,
  lateFeeLongMin: 200,
  lateFeeLongMax: 250,
  cancelHours: 24,
  messageLang: "nl",
  cloudUrl: "",
  cloudLastAt: null,
  ownerPayPct: 40,
  ownerStaffId: "eigenaresse",
  webUrl: "",
  webToken: "",
  openingBalance: null,
  budgets: {},
};

/* ------------------------------------------------- kas ↔ bank (v2.4) */

/** Geld verplaatsen tussen kas en bank (storten of opnemen); verandert het totaal niet. */
export interface CashMove {
  id: string;
  date: string;
  from: PayMethod; // "cash" = kas → bank (storten), "bank" = bank → kas (opnemen)
  amount: number;
  note: string;
}

/* ---------------------------------------------- zaak ↔ privé (v2.1, eenmanszaak) */

/**
 * Geld tussen zaak en privé. Bij een eenmanszaak is het salaris van de eigenaresse
 * een privé-opname: het verlaagt de winst niet, wel het geld dat in de zaak blijft.
 *   opname  = zaak → privé (salaris of ander geld voor privé)
 *   inbreng = privé → zaak
 */
export type TransferKind = "salaris" | "opname" | "inbreng";
export interface Transfer {
  id: string;
  date: string;
  kind: TransferKind;
  amount: number;
  method: PayMethod;
  note: string;
}

export const PERSONAL_CATEGORIES = [
  "Wonen",
  "Boodschappen",
  "Vervoer",
  "Telefoon & internet",
  "Kinderen & familie",
  "Gezondheid",
  "Kleding & verzorging",
  "Uitgaan & vrije tijd",
  "Sparen",
  "Overig",
] as const;
export type PersonalCategory = (typeof PERSONAL_CATEGORIES)[number];

/** Privébudget: inkomsten en uitgaven van de eigenaresse zelf, los van de zaakcijfers. */
export interface PersonalEntry {
  id: string;
  date: string;
  type: "inkomst" | "uitgave";
  category: PersonalCategory | "Inkomen";
  description: string;
  amount: number;
  method: PayMethod;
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
  /** v2.1 — ontbreken in oudere gegevens/back-ups; normalize() vult ze aan */
  transfers: Transfer[];
  personal: PersonalEntry[];
  /** v2.4 — ontbreekt in oudere gegevens; normalize() vult aan */
  cashMoves: CashMove[];
}

/* -------------------------------------------------------------- prijslijst */

/** Prijslijst The Nail Club (story "Price List", alle prijzen in SRD). Duur is nog niet bekend: 0. */
export const PRICE_LIST: Omit<Service, "id">[] = [
  { name: "Gel Overlay", category: "Handen", price: 400, duration: 0, active: true },
  { name: "BIAB", category: "Handen", price: 600, duration: 0, active: true },
  { name: "Gel X", category: "Handen", price: 700, duration: 0, active: true },
  { name: "Lengte Medium", category: "Lengte (toeslag)", price: 100, duration: 0, active: true },
  { name: "Lengte Long", category: "Lengte (toeslag)", price: 200, duration: 0, active: true },
  { name: "Lengte XL", category: "Lengte (toeslag)", price: 300, duration: 0, active: true },
  { name: "French", category: "Full set designs (toeslag)", price: 100, duration: 0, active: true },
  { name: "Ombre", category: "Full set designs (toeslag)", price: 150, duration: 0, active: true },
  { name: "Cat Eye", category: "Full set designs (toeslag)", price: 200, duration: 0, active: true },
  { name: "Full Set Removal (voeten)", category: "Voeten", price: 150, duration: 0, active: true },
  { name: "Gel Polish (voeten)", category: "Voeten", price: 350, duration: 0, active: true },
  { name: "BIAB (voeten)", category: "Voeten", price: 400, duration: 0, active: true },
  { name: "Removal per nail", category: "Extra's", price: 50, duration: 0, active: true, perUnit: true },
  { name: "Fix per nail (na 4 dagen)", category: "Extra's", price: 75, duration: 0, active: true, perUnit: true },
  { name: "Full Set Removal (handen)", category: "Extra's", price: 200, priceMax: 275, duration: 0, active: true },
];

export const SERVICE_CATEGORIES = ["Handen", "Lengte (toeslag)", "Full set designs (toeslag)", "Voeten", "Extra's", "Overig"];

const priceListServices = (): Service[] => PRICE_LIST.map((s, i) => ({ ...s, id: `pl-${i + 1}` }));

/** Voegt ontbrekende behandelingen uit de prijslijst toe (op naam). Geeft het aantal toegevoegde terug. */
export function loadPriceList(): number {
  let added = 0;
  update((d) => {
    const have = new Set(d.services.map((s) => s.name.toLowerCase()));
    const extra = priceListServices().filter((s) => !have.has(s.name.toLowerCase())).map((s) => ({ ...s, id: uid() }));
    added = extra.length;
    return { ...d, services: [...d.services, ...extra] };
  });
  return added;
}

/** Regels van een afspraak: behandeling, aantal, bedrag volgens de prijslijst. */
export function lineItems(d: Data, a: Pick<Appointment, "serviceIds" | "serviceQty">) {
  return a.serviceIds
    .map((id) => {
      const service = d.services.find((s) => s.id === id);
      if (!service) return null;
      const qty = service.perUnit ? Math.max(1, a.serviceQty?.[id] ?? 1) : 1;
      return { service, qty, amount: service.price * qty };
    })
    .filter((x): x is { service: Service; qty: number; amount: number } => x !== null);
}

/* ------------------------------------------------------------------ setup */

// Opslagsleutel "nailclub-dashboard-v1": zie lib/vault.ts (DATA_KEY).

export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function empty(): Data {
  const now = new Date().toISOString();
  return {
    version: 1,
    settings: { ...DEFAULT_SETTINGS, createdAt: now },
    services: priceListServices(),
    clients: [],
    // De eigenaresse zelf, zodat afspraken direct aan iemand gekoppeld kunnen worden.
    staff: [{ id: "eigenaresse", name: "Eigenaresse", commissionPct: 0, active: true }],
    appointments: [],
    sales: [],
    expenses: [],
    stock: [],
    transfers: [],
    personal: [],
    cashMoves: [],
  };
}

/** Vult ontbrekende velden aan (oudere back-ups, v1). */
export function normalize(d: Data): Data {
  return { ...empty(), ...d, services: d.services, settings: { ...DEFAULT_SETTINGS, ...d.settings } };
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

/*
 * v2.2: de gegevens staan versleuteld in de browser (zie lib/vault.ts). De store begint leeg en
 * wordt pas gevuld na het inloggen (hydrate). Opslaan gaat via de kluis (setPersister); zolang er
 * niet is ingelogd wordt er niets weggeschreven, dus ook nooit een lege toestand over de echte gegevens.
 */
let state: Data = empty();
let saveError = false;
const listeners = new Set<() => void>();
let persister: ((d: Data) => void) | null = null;

export function setPersister(fn: (d: Data) => void) {
  persister = fn;
}

/** Gegevens na het inloggen in het geheugen zetten (zonder opnieuw op te slaan). */
export function hydrate(d: Data) {
  state = d;
  listeners.forEach((l) => l());
}

function persist() {
  if (!persister) return;
  try {
    persister(state);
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
  update(() => normalize(d));
}

export function resetAll() {
  update(() => empty());
}

export const hasSaveError = () => saveError;

/** Luisteren naar elke wijziging (voor de automatische online back-up). */
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const getData = () => state;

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

type ListKey = "services" | "clients" | "staff" | "appointments" | "sales" | "expenses" | "stock" | "transfers" | "personal" | "cashMoves";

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
          a.saleId === id
            ? { ...a, saleId: undefined, status: "gepland", lateFee: undefined }
            : a.deposit?.saleId === id
              ? { ...a, deposit: undefined, depositForfeited: undefined }
              : a,
        ),
      };
    }
    // Afspraak weg: bijbehorende aanbetaling hoort er niet meer bij als losse post; die blijft wel in de kassa.
    return next;
  });
}

export function updateSettings(patch: Partial<Settings>) {
  update((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
}

/** Rekent een afspraak af: maakt een verkoop en zet de afspraak op voltooid. */
export function checkout(appt: Appointment, amount: number, method: PayMethod, description: string, lateFee = 0) {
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
      a.id === appt.id
        ? { ...a, status: "voltooid", saleId, lateFee: lateFee || undefined, price: amount + (a.deposit?.amount ?? 0) - lateFee }
        : a,
    ),
  }));
}

/** Legt een ontvangen aanbetaling vast als kassaregel en koppelt die aan de afspraak. */
export function recordDeposit(appt: Appointment, amount: number, method: PayMethod, date: string, clientName: string) {
  const saleId = uid();
  update((d) => ({
    ...d,
    sales: [
      ...d.sales,
      { id: saleId, date, description: `Aanbetaling ${clientName}`, category: "Aanbetaling", amount, method, clientId: appt.clientId || undefined, staffId: appt.staffId || undefined, appointmentId: appt.id },
    ],
    appointments: d.appointments.map((a) => (a.id === appt.id ? { ...a, deposit: { amount, method, date, saleId } } : a)),
  }));
}

/** Annuleren of no-show volgens salonbeleid: aanbetaling houden (vervalt) of terugbetalen (kassaregel weg). */
export function closeAppointment(appt: Appointment, status: "geannuleerd" | "no-show", keepDeposit: boolean) {
  update((d) => ({
    ...d,
    sales: appt.deposit && !keepDeposit ? d.sales.filter((x) => x.id !== appt.deposit!.saleId) : d.sales,
    appointments: d.appointments.map((a) =>
      a.id === appt.id
        ? { ...a, status, deposit: keepDeposit ? a.deposit : undefined, depositForfeited: keepDeposit && !!a.deposit ? true : undefined }
        : a,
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
  const n = new Date();
  const stamp = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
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

/* ------------------------------------------------------- salaris eigenaresse */

/**
 * Opgebouwd salaris in een periode: ownerPayPct van de behandelprijs van haar eigen
 * afgerekende klanten. Toeslagen voor te laat komen en productverkoop tellen niet mee.
 * - afgerekende afspraak: a.price (behandelprijs incl. aanbetaling, zonder toeslag)
 * - losse kassaregel "Behandeling" zonder afspraak: het bedrag
 */
export function ownerPayBase(d: Data, from: string, to: string) {
  // Eenmanszaak: alle afgerekende klanten zijn van haar, ongeacht de (oude) medewerker-koppeling.
  const appts = d.appointments.filter((a) => a.status === "voltooid" && a.date >= from && a.date <= to);
  const loose = d.sales.filter((x) => x.category === "Behandeling" && !x.appointmentId && x.date >= from && x.date <= to);
  const base = appts.reduce((t, a) => t + a.price, 0) + loose.reduce((t, x) => t + x.amount, 0);
  return { base, count: appts.length + loose.length, accrued: (base * d.settings.ownerPayPct) / 100 };
}

const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((t, x) => t + f(x), 0);

/**
 * De twee potjes op één rekening (sinds het begin in de app, zonder beginsaldo):
 *   zaak  = kassa − kosten − opnames (salaris + overig) + inbreng
 *   privé = opnames − inbreng + privé-inkomsten − privé-uitgaven
 * Plus het salaris dat is opgebouwd maar nog niet uitbetaald.
 */
export function moneySplit(d: Data, upTo = "9999-12-31") {
  const upto = <T extends { date: string }>(xs: T[]) => xs.filter((x) => x.date <= upTo);
  const tr = upto(d.transfers);
  const kassa = sum(upto(d.sales), (x) => x.amount);
  const kosten = sum(upto(d.expenses), (x) => x.amount);
  const salarisBetaald = sum(tr.filter((t) => t.kind === "salaris"), (t) => t.amount);
  const opnames = sum(tr.filter((t) => t.kind === "opname"), (t) => t.amount);
  const inbreng = sum(tr.filter((t) => t.kind === "inbreng"), (t) => t.amount);
  const p = upto(d.personal);
  const privIn = sum(p.filter((x) => x.type === "inkomst"), (x) => x.amount);
  const privUit = sum(p.filter((x) => x.type === "uitgave"), (x) => x.amount);
  const opgebouwd = ownerPayBase(d, "0000-01-01", upTo).accrued;
  return {
    kassa, kosten, salarisBetaald, opnames, inbreng, privIn, privUit, opgebouwd,
    zaak: kassa - kosten - salarisBetaald - opnames + inbreng,
    prive: salarisBetaald + opnames - inbreng + privIn - privUit,
    teBetalen: Math.max(0, opgebouwd - salarisBetaald),
  };
}

/* ------------------------------------------------------- saldo kas/bank (v2.4) */

/**
 * Saldo van kas en bank vanaf het beginsaldo. Zaak en privé lopen via dezelfde kas en rekening,
 * dus geld tussen zaak en privé (salaris, opname, inbreng) verandert het saldo niet.
 *   + kassa (incl. aanbetalingen) + privé-inkomsten − kosten − privé-uitgaven ± kas↔bank
 */
export function balance(d: Data, upTo = "9999-12-31") {
  const ob = d.settings.openingBalance;
  if (!ob) return null;
  const inR = (x: { date: string }) => x.date >= ob.date && x.date <= upTo;
  const per = (m: PayMethod) =>
    sum(d.sales.filter((x) => inR(x) && x.method === m), (x) => x.amount) +
    sum(d.personal.filter((x) => inR(x) && x.method === m), (x) => (x.type === "inkomst" ? x.amount : -x.amount)) -
    sum(d.expenses.filter((x) => inR(x) && x.method === m), (x) => x.amount) +
    sum((d.cashMoves ?? []).filter(inR), (x) => (x.from === m ? -x.amount : x.amount));
  const cash = ob.cash + per("cash");
  const bank = ob.bank + per("bank");
  return { since: ob.date, cash, bank, total: cash + bank };
}

export const budgetKey = (scope: "zaak" | "prive", category: string) => `${scope}:${category}`;

/* ------------------------------------------------- cijfers per periode (v2.4) */

/**
 * Eén plek voor de geldcijfers van een periode, zodat Financiën en Salaris & privé hetzelfde laten zien.
 *   winst     = omzet − kosten (vóór salaris; daarover gaat de belasting)
 *   zaakOver  = winst − uitbetaald salaris − opnames + inbreng   → wat er deze periode echt in de zaak blijft
 *   vanZaak   = uitbetaald salaris + opnames − inbreng            → wat zij netto uit de zaak kreeg
 *   priveOver = vanZaak + extra inkomen − privé-uitgaven          → wat zij overhoudt
 */
export function finance(d: Data, from: string, to: string) {
  const inR = <T extends { date: string }>(xs: T[]) => xs.filter((x) => x.date >= from && x.date <= to);
  const tr = inR(d.transfers);
  const omzet = sum(inR(d.sales), (x) => x.amount);
  const kosten = sum(inR(d.expenses), (x) => x.amount);
  const salarisBetaald = sum(tr.filter((t) => t.kind === "salaris"), (t) => t.amount);
  const opnames = sum(tr.filter((t) => t.kind === "opname"), (t) => t.amount);
  const inbreng = sum(tr.filter((t) => t.kind === "inbreng"), (t) => t.amount);
  const p = inR(d.personal);
  const extraIn = sum(p.filter((x) => x.type === "inkomst"), (x) => x.amount);
  const priveUit = sum(p.filter((x) => x.type === "uitgave"), (x) => x.amount);
  const verdiend = ownerPayBase(d, from, to).accrued;
  const winst = omzet - kosten;
  const vanZaak = salarisBetaald + opnames - inbreng;
  // Geld van de zaak per betaalwijze: kassa − kosten − naar haar + inbreng, plus kas ↔ bank. Cash + bank = zaakOver.
  const zaakVia = (m: PayMethod) =>
    sum(inR(d.sales).filter((x) => x.method === m), (x) => x.amount) -
    sum(inR(d.expenses).filter((x) => x.method === m), (x) => x.amount) -
    sum(tr.filter((t) => t.kind !== "inbreng" && t.method === m), (t) => t.amount) +
    sum(tr.filter((t) => t.kind === "inbreng" && t.method === m), (t) => t.amount) +
    sum(inR(d.cashMoves ?? []), (x) => (x.from === m ? -x.amount : x.amount));
  return {
    zaakCash: zaakVia("cash"),
    zaakBank: zaakVia("bank"),
    omzet, kosten, winst, salarisBetaald, opnames, inbreng, extraIn, priveUit, verdiend,
    zaakOver: winst - salarisBetaald - opnames + inbreng,
    zaakNaVolledigSalaris: winst - verdiend - opnames + inbreng,
    vanZaak,
    priveOver: vanZaak + extraIn - priveUit,
  };
}
