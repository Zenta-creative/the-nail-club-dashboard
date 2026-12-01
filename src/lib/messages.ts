import type { Appointment, Data } from "./store";
import { lineItems } from "./store";
import { fromISO, money, MONTHS } from "./format";

const DAYS_NL = ["zondag", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag"];
const DAYS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function when(iso: string, time: string, lang: "nl" | "en") {
  const d = fromISO(iso);
  return lang === "nl"
    ? `${DAYS_NL[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} om ${time}`
    : `${DAYS_EN[d.getDay()]} ${d.getDate()} ${MONTHS_EN[d.getMonth()]} at ${time}`;
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

/** Bevestiging direct na het boeken, met de salonregels uit het beleid. */
export function confirmationText(d: Data, a: Appointment) {
  const s = d.settings;
  const lang = s.messageLang;
  const client = d.clients.find((c) => c.id === a.clientId);
  const items = lineItems(d, a).map((l) => (l.qty > 1 ? `${l.service.name} ×${l.qty}` : l.service.name)).join(", ");
  const dep = a.deposit?.amount ?? 0;
  if (lang === "en") {
    return [
      `Hi ${firstName(client?.name ?? "")}! Your appointment at ${s.salonName} is confirmed ✨`,
      ``,
      `📅 ${when(a.date, a.time, "en")}`,
      items ? `💅 ${items}` : "",
      `💰 ${money(a.price)}${dep ? ` (deposit received: ${money(dep)}, deducted from your total)` : ""}`,
      ``,
      `Please note:`,
      `• Arriving up to 15 minutes late incurs an additional fee of ${money(s.lateFeeShort)}.`,
      `• More than 15 minutes late may result in a cancellation${dep ? " and the deposit will be forfeited" : ""}.`,
      dep ? `• Deposits are non-refundable for cancellations made within ${s.cancelHours} hours of your appointment.` : "",
      `• Feeling unwell? Let us know in advance and we'll find a solution together.`,
      ``,
      `See you soon! ${s.instagram}`,
    ].filter((l, i, arr) => l !== "" || arr[i - 1] !== "").join("\n");
  }
  return [
    `Hoi ${firstName(client?.name ?? "")}! Je afspraak bij ${s.salonName} staat vast ✨`,
    ``,
    `📅 ${when(a.date, a.time, "nl")}`,
    items ? `💅 ${items}` : "",
    `💰 ${money(a.price)}${dep ? ` (aanbetaling ontvangen: ${money(dep)}, gaat van het totaal af)` : ""}`,
    ``,
    `Goed om te weten:`,
    `• Tot 15 minuten te laat: toeslag van ${money(s.lateFeeShort)}.`,
    `• Meer dan 15 minuten te laat kan betekenen dat de afspraak vervalt${dep ? " en de aanbetaling niet terugkomt" : ""}.`,
    dep ? `• Annuleren binnen ${s.cancelHours} uur voor de afspraak: de aanbetaling wordt niet terugbetaald.` : "",
    `• Voel je je niet lekker? Laat het ons vooraf weten, dan zoeken we samen een oplossing.`,
    ``,
    `Tot dan! ${s.instagram}`,
  ].filter((l, i, arr) => l !== "" || arr[i - 1] !== "").join("\n");
}

/** Herinnering, bv. de dag ervoor. */
export function reminderText(d: Data, a: Appointment) {
  const s = d.settings;
  const client = d.clients.find((c) => c.id === a.clientId);
  return s.messageLang === "en"
    ? `Hi ${firstName(client?.name ?? "")}! A friendly reminder of your appointment at ${s.salonName} on ${when(a.date, a.time, "en")}. Please arrive on time; up to 15 minutes late incurs a ${money(s.lateFeeShort)} fee. See you then! 💅`
    : `Hoi ${firstName(client?.name ?? "")}! Een herinnering aan je afspraak bij ${s.salonName} op ${when(a.date, a.time, "nl")}. Kom je op tijd? Tot 15 minuten te laat kost ${money(s.lateFeeShort)} extra. Tot dan! 💅`;
}
