/**
 * Website-boekingen (v2.3): aanvragen van klanten ophalen en afhandelen via de website-API
 * (the-nail-club-website/worker). Toegang met de salon-code (OWNER_TOKEN).
 */
import { uid, update, type Appointment, type Client, type Data } from "./store";

export type WebStatus = "aangevraagd" | "voorstel" | "bevestigd" | "geweigerd" | "geannuleerd";

export interface WebBooking {
  id: string;
  date: string;
  time: string;
  services: { id: string; name: string; price: number; qty: number }[];
  note: string;
  listPrice: number;
  discount: { label: string; pct: number } | null;
  price: number;
  goodieBag: boolean;
  status: WebStatus;
  proposed: { date: string; time: string } | null;
  salonNote: string | null;
  createdAt: string;
  account: { id: string; name: string; phone: string; email: string; birthday: string };
}

const clean = (u: string) => {
  let x = u.trim().replace(/\s+/g, "");
  if (x && !/^https?:\/\//i.test(x)) x = "https://" + x;
  return x.replace(/\/+$/, "");
};

async function call<T>(d: Data, path: string, body?: unknown): Promise<T> {
  const { webUrl, webToken } = d.settings;
  if (!webUrl || !webToken) throw new Error("Website-boekingen zijn nog niet gekoppeld (Back-up & instellingen).");
  let res: Response;
  try {
    res = await fetch(`${clean(webUrl)}/api/owner${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${webToken.trim()}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Geen verbinding met de website. Controleer internet en het adres.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401) throw new Error("Salon-code klopt niet.");
  if (!res.ok) throw new Error(data.error ?? `Website gaf een fout (${res.status}).`);
  return data;
}

export const isLinked = (d: Data) => !!d.settings.webUrl && !!d.settings.webToken;
export const fetchWebBookings = async (d: Data) => (await call<{ bookings: WebBooking[] }>(d, "/bookings?status=all")).bookings;
export const acceptWeb = (d: Data, id: string, note = "") => call(d, `/bookings/${id}`, { action: "accept", note });
export const declineWeb = (d: Data, id: string, note = "") => call(d, `/bookings/${id}`, { action: "decline", note });
export const proposeWeb = (d: Data, id: string, date: string, time: string, note = "") => call(d, `/bookings/${id}`, { action: "propose", date, time, note });
export const resetLink = (d: Data, email: string) => call<{ url: string; validHours: number }>(d, "/reset-link", { email });

/** Website-behandeling → naam in de prijslijst van het dashboard. */
const SERVICE_NAMES: Record<string, string> = {
  "gel-overlay": "Gel Overlay",
  biab: "BIAB",
  "gel-x": "Gel X",
  "lengte-medium": "Lengte Medium",
  "lengte-long": "Lengte Long",
  "lengte-xl": "Lengte XL",
  french: "French",
  ombre: "Ombre",
  "cat-eye": "Cat Eye",
  "voeten-removal": "Full Set Removal (voeten)",
  "voeten-gel": "Gel Polish (voeten)",
  "voeten-biab": "BIAB (voeten)",
  "removal-nail": "Removal per nail",
  "fix-nail": "Fix per nail (na 4 dagen)",
  "removal-handen": "Full Set Removal (handen)",
};

const digits = (s: string) => s.replace(/\D/g, "");
export const findClient = (d: Data, phone: string) => d.clients.find((c) => digits(c.phone) && digits(c.phone).endsWith(digits(phone).slice(-7)));
export const importedAppointment = (d: Data, webId: string) => d.appointments.find((a) => a.webBookingId === webId);

/** Zet een (bevestigde) website-boeking in de agenda. Klant wordt op telefoonnummer herkend of aangemaakt. */
export function importToAgenda(b: WebBooking): Appointment | null {
  let created: Appointment | null = null;
  update((d) => {
    if (importedAppointment(d, b.id)) return d;
    const date = b.date; // na akkoord met een voorstel zet de server de nieuwe datum al in date
    let client: Client | undefined = findClient(d, b.account.phone);
    const clients = [...d.clients];
    if (!client) {
      client = { id: uid(), name: b.account.name, phone: b.account.phone, birthday: b.account.birthday, notes: "", createdAt: new Date().toISOString() };
      clients.push(client);
    }
    const serviceIds: string[] = [];
    const serviceQty: Record<string, number> = {};
    const missing: string[] = [];
    for (const s of b.services) {
      const name = SERVICE_NAMES[s.id] ?? s.name;
      const local = d.services.find((x) => x.name.toLowerCase() === name.toLowerCase());
      if (!local) {
        missing.push(s.qty > 1 ? `${s.name} × ${s.qty}` : s.name);
        continue;
      }
      serviceIds.push(local.id);
      if (s.qty > 1) serviceQty[local.id] = s.qty;
    }
    const notes = [
      "Online aangevraagd via de website.",
      b.discount ? `Korting: ${b.discount.label} (${b.discount.pct}%), lijstprijs SRD ${b.listPrice}.` : "",
      b.goodieBag ? "Kerst-goodie bag." : "",
      missing.length ? `Niet in prijslijst: ${missing.join(", ")}.` : "",
      b.note ? `Klant: ${b.note}` : "",
    ].filter(Boolean).join(" ");
    created = {
      id: uid(),
      date,
      time: b.time,
      clientId: client.id,
      serviceIds,
      serviceQty: Object.keys(serviceQty).length ? serviceQty : undefined,
      staffId: d.staff.some((s) => s.id === d.settings.ownerStaffId) ? d.settings.ownerStaffId : d.staff[0]?.id ?? "",
      price: b.price,
      status: "gepland",
      channel: "Website",
      notes,
      webBookingId: b.id,
    };
    return { ...d, clients, appointments: [...d.appointments, created] };
  });
  return created;
}
