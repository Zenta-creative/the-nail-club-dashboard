/**
 * Kluis (v2.2): de gegevens staan versleuteld in de browser.
 *
 * - Zelfde opslagsleutel (`nailclub-dashboard-v1`) en zelfde datamodel; alleen de inhoud is nu
 *   een versleuteld pakket: { vault: 1, salt, iv, ct } met ct = AES-GCM(JSON(Data)).
 * - Sleutel = PBKDF2 uit het wachtwoord van de eigenaresse. Dat is hetzelfde wachtwoord als voor de
 *   online back-up, met dezelfde salt, zodat één afleiding bij het inloggen alles opent.
 * - De sleutel staat alleen in het geheugen. Herladen of het automatische slot = opnieuw inloggen.
 * - Ook de koppeling met de back-upserver (adres, back-upcode, back-upsleutel) staat versleuteld.
 *
 * Wachtwoord kwijt = gegevens op dit apparaat en online back-ups onleesbaar. Alleen een
 * gedownload back-upbestand kan dan nog worden teruggezet.
 */
import { empty, hydrate, normalize, setPersister, validate, type Data } from "./store";
import { setCloudMemory, type CloudConfig } from "./cloud";

export const DATA_KEY = "nailclub-dashboard-v1";
export const CLOUD_KEY = "nailclub-cloud-v1";
const ITERATIONS = 310_000; // gelijk aan de online back-up

interface Sealed {
  vault: 1;
  salt: string;
  iv: string;
  ct: string;
}

export const b64 = (buf: ArrayBuffer | Uint8Array<ArrayBuffer>) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function deriveRaw(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, base, 256);
  return new Uint8Array(bits);
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((x, i) => x === b[i]);

async function seal(value: unknown, raw: Uint8Array<ArrayBuffer>, salt: string): Promise<Sealed> {
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { vault: 1, salt, iv: b64(iv), ct: b64(ct) };
}

async function open<T>(s: Sealed, raw: Uint8Array<ArrayBuffer>): Promise<T> {
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(s.iv) }, key, unb64(s.ct));
  return JSON.parse(new TextDecoder().decode(plain)) as T;
}

const read = (k: string): unknown => {
  try {
    const raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const isSealed = (o: unknown): o is Sealed =>
  !!o && typeof o === "object" && (o as Sealed).vault === 1 && typeof (o as Sealed).ct === "string";
const isPlainCloud = (o: unknown): o is CloudConfig =>
  !!o && typeof o === "object" && typeof (o as CloudConfig).key === "string" && typeof (o as CloudConfig).salt === "string";

/* -------------------------------------------------------------- sessie */

let session: { raw: Uint8Array<ArrayBuffer>; salt: string } | null = null;
let writes: Promise<void> = Promise.resolve();
let writeError = false;

export const isUnlocked = () => !!session;
export const hasWriteError = () => writeError;

/** Schrijft versleuteld weg, in volgorde (de laatste wijziging wint altijd). */
function queue(k: string, value: unknown) {
  if (!session) return;
  const { raw, salt } = session;
  writes = writes
    .then(async () => {
      localStorage.setItem(k, JSON.stringify(await seal(value, raw, salt)));
      writeError = false;
    })
    .catch(() => {
      writeError = true;
    });
}

/** Wacht tot alle wijzigingen versleuteld zijn opgeslagen. */
export const flush = () => writes;

function startSession(raw: Uint8Array<ArrayBuffer>, salt: string, data: Data, cloud: CloudConfig | null) {
  session = { raw, salt };
  setCloudMemory(cloud);
  hydrate(data);
  setPersister((d) => queue(DATA_KEY, d));
}

/** Slaat de back-upkoppeling versleuteld op (null = ontkoppelen). */
export function saveCloud(cfg: CloudConfig | null) {
  setCloudMemory(cfg);
  if (!cfg) {
    writes = writes.then(() => localStorage.removeItem(CLOUD_KEY));
    return;
  }
  queue(CLOUD_KEY, cfg);
}

/** Controleert of dit het inlogwachtwoord is (voor het koppelen van de online back-up). */
export async function isSessionPassword(password: string) {
  if (!session) return false;
  return sameBytes(await deriveRaw(password, unb64(session.salt)), session.raw);
}

export const sessionKey = () => (session ? { raw: session.raw, salt: session.salt } : null);

/**
 * Nieuwe salt/sleutel (bij koppelen aan een bestaande online back-up van een ander apparaat):
 * alles opnieuw versleutelen met de sleutel van die back-up.
 */
export function rekey(raw: Uint8Array<ArrayBuffer>, salt: string, data: Data, cloud: CloudConfig | null) {
  session = { raw, salt };
  queue(DATA_KEY, data);
  if (cloud) queue(CLOUD_KEY, cloud);
}

/* -------------------------------------------------------------- toestand */

export type VaultMode =
  | { kind: "locked" } // versleuteld: inloggen
  | { kind: "migrate" } // bestaande, nog leesbare gegevens + gekoppelde back-up: back-upwachtwoord invullen
  | { kind: "new"; hasData: boolean }; // nog geen wachtwoord: nieuw wachtwoord kiezen

export function vaultMode(): VaultMode {
  const data = read(DATA_KEY);
  if (isSealed(data)) return { kind: "locked" };
  if (isPlainCloud(read(CLOUD_KEY))) return { kind: "migrate" };
  return { kind: "new", hasData: !!data };
}

/** Inloggen. Gooit een fout bij een verkeerd wachtwoord. */
export async function unlock(password: string) {
  const sealed = read(DATA_KEY);
  if (!isSealed(sealed)) throw new Error("Er is niets om te openen.");
  const raw = await deriveRaw(password, unb64(sealed.salt));
  let data: Data;
  try {
    const d = await open<unknown>(sealed, raw);
    if (!validate(d)) throw new Error();
    data = normalize(d);
  } catch {
    throw new Error("Wachtwoord klopt niet.");
  }
  const c = read(CLOUD_KEY);
  let cloud: CloudConfig | null = null;
  if (isSealed(c)) {
    try {
      cloud = await open<CloudConfig>(c, raw);
    } catch {
      cloud = null; // koppeling onleesbaar: opnieuw koppelen in Instellingen
    }
  }
  startSession(raw, sealed.salt, data, cloud);
}

/**
 * Eerste keer beveiligen. Bij een gekoppelde online back-up moet het wachtwoord van die back-up
 * worden gebruikt (dat wordt gecontroleerd); anders kiest ze een nieuw wachtwoord.
 * De leesbare gegevens worden pas overschreven als de versleutelde versie te openen is.
 */
export async function setup(password: string) {
  const plainData = read(DATA_KEY);
  const data: Data = plainData && validate(plainData) ? normalize(plainData) : empty();
  const c = read(CLOUD_KEY);
  let raw: Uint8Array<ArrayBuffer>;
  let salt: string;
  let cloud: CloudConfig | null = null;
  if (isPlainCloud(c)) {
    raw = await deriveRaw(password, unb64(c.salt));
    if (!sameBytes(raw, unb64(c.key))) throw new Error("Dit is niet het wachtwoord van de online back-up.");
    salt = c.salt;
    cloud = c;
  } else {
    salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    raw = await deriveRaw(password, unb64(salt));
  }
  const sealedData = await seal(data, raw, salt);
  const check = await open<unknown>(sealedData, raw);
  if (!validate(check)) throw new Error("Versleutelen mislukt. Er is niets gewijzigd.");
  const sealedCloud = cloud ? await seal(cloud, raw, salt) : null;
  localStorage.setItem(DATA_KEY, JSON.stringify(sealedData));
  if (sealedCloud) localStorage.setItem(CLOUD_KEY, JSON.stringify(sealedCloud));
  startSession(raw, salt, data, cloud);
}

/**
 * Wachtwoord wijzigen (ingelogd): nieuwe salt en sleutel, alles opnieuw versleuteld.
 * Nieuwe online back-ups gebruiken het nieuwe wachtwoord; oudere dagkopieën blijven bij het oude.
 */
export async function changePassword(current: string, next: string, data: Data, cloud: CloudConfig | null) {
  if (!(await isSessionPassword(current))) throw new Error("Huidig wachtwoord klopt niet.");
  if (next.length < 10) throw new Error("Nieuw wachtwoord moet minstens 10 tekens hebben.");
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const raw = await deriveRaw(next, unb64(salt));
  const nextCloud = cloud ? { ...cloud, salt, key: b64(raw) } : null;
  session = { raw, salt };
  setCloudMemory(nextCloud);
  queue(DATA_KEY, data);
  if (nextCloud) queue(CLOUD_KEY, nextCloud);
  await flush();
}

/**
 * Back-upwachtwoord vergeten bij de overstap: alleen de (nog leesbare) koppeling weghalen.
 * De gegevens blijven staan; daarna kiest ze een nieuw wachtwoord en koppelt ze opnieuw.
 */
export function dropPlainCloud() {
  if (isPlainCloud(read(CLOUD_KEY))) localStorage.removeItem(CLOUD_KEY);
}

/** Wachtwoord vergeten: alles op dit apparaat wissen (online back-ups blijven staan). */
export function wipeDevice() {
  localStorage.removeItem(DATA_KEY);
  localStorage.removeItem(CLOUD_KEY);
}

/** Vergrendelen: eerst alles wegschrijven, dan herladen (sleutel en gegevens uit het geheugen). */
export async function lockNow() {
  await flush();
  session = null;
  history.replaceState(null, "", window.location.pathname);
  window.location.reload();
}
