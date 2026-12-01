const srd = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "SRD", minimumFractionDigits: 2 });
const srd0 = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "SRD", maximumFractionDigits: 0 });

export const money = (n: number) => srd.format(n || 0);
export const money0 = (n: number) => srd0.format(Math.round(n || 0));
export const pct = (n: number) => `${(Math.round(n * 10) / 10).toLocaleString("nl-NL")}%`;

export const MONTHS_SHORT = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
export const MONTHS = [
  "januari", "februari", "maart", "april", "mei", "juni",
  "juli", "augustus", "september", "oktober", "november", "december",
];
const DAYS = ["zo", "ma", "di", "wo", "do", "vr", "za"];

const pad = (n: number) => String(n).padStart(2, "0");

export const toISO = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toISO(new Date());
export const fromISO = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addDays = (iso: string, n: number) => {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
};

export const nlDate = (iso: string) => {
  if (!iso) return "—";
  const d = fromISO(iso);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}`;
};
export const nlDateShort = (iso: string) => {
  if (!iso) return "—";
  const d = fromISO(iso);
  return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
};

export const monthKey = (iso: string) => iso.slice(0, 7);

/** Startdatum (maandag) van de week waarin iso valt. */
export const weekStart = (iso: string) => {
  const d = fromISO(iso);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return toISO(d);
};

export type Period = "week" | "maand" | "vorigemaand" | "jaar";

export function periodRange(p: Period, ref = today()): { from: string; to: string; prevFrom: string; prevTo: string; label: string } {
  const d = fromISO(ref);
  if (p === "week") {
    const from = weekStart(ref);
    const to = addDays(from, 6);
    return { from, to, prevFrom: addDays(from, -7), prevTo: addDays(from, -1), label: "deze week" };
  }
  if (p === "jaar") {
    const y = d.getFullYear();
    return { from: `${y}-01-01`, to: `${y}-12-31`, prevFrom: `${y - 1}-01-01`, prevTo: `${y - 1}-12-31`, label: String(y) };
  }
  const base = p === "vorigemaand" ? new Date(d.getFullYear(), d.getMonth() - 1, 1) : new Date(d.getFullYear(), d.getMonth(), 1);
  const from = toISO(base);
  const to = toISO(new Date(base.getFullYear(), base.getMonth() + 1, 0));
  const prev = new Date(base.getFullYear(), base.getMonth() - 1, 1);
  return {
    from,
    to,
    prevFrom: toISO(prev),
    prevTo: toISO(new Date(prev.getFullYear(), prev.getMonth() + 1, 0)),
    label: `${MONTHS[base.getMonth()]} ${base.getFullYear()}`,
  };
}

export const inRange = (iso: string, from: string, to: string) => iso >= from && iso <= to;

export function delta(cur: number, prev: number): { delta: string; deltaColor: "lime" | "rose" | "neutral" } {
  if (prev === 0) return { delta: cur === 0 ? "0%" : "Nieuw", deltaColor: "neutral" };
  const ch = ((cur - prev) / Math.abs(prev)) * 100;
  const r = Math.round(ch * 10) / 10;
  if (r === 0) return { delta: "0%", deltaColor: "neutral" };
  return { delta: `${r > 0 ? "+" : ""}${r.toLocaleString("nl-NL")}%`, deltaColor: r > 0 ? "lime" : "rose" };
}

/** Dagen tot de volgende verjaardag (0 = vandaag). */
export function daysToBirthday(birthday: string, ref = today()) {
  if (!birthday) return Infinity;
  const r = fromISO(ref);
  const [, m, dd] = birthday.split("-").map(Number);
  let next = new Date(r.getFullYear(), m - 1, dd);
  if (toISO(next) < ref) next = new Date(r.getFullYear() + 1, m - 1, dd);
  return Math.round((next.getTime() - r.getTime()) / 86400000);
}

export const daysBetween = (a: string, b: string) =>
  Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);

/** Lokale kalenderdatum (Paramaribo) van een ISO-tijdstempel, in plaats van de UTC-datum. */
export const localDay = (iso: string) => toISO(new Date(iso));
