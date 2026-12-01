/**
 * Online back-up, versleuteld in de browser.
 *
 * - Sleutel: PBKDF2(SHA-256, 310.000 rondes) uit het wachtwoord van de eigenaresse + een willekeurige salt.
 * - Versleuteling: AES-GCM 256 bit. De server (Cloudflare Worker) ziet alleen versleutelde tekst.
 * - Toegang tot de server: een back-upcode (BACKUP_TOKEN) die Zenta bij de installatie instelt.
 *
 * Let op: wachtwoord kwijt = online back-ups onleesbaar. Niemand (ook Zenta niet) kan ze herstellen.
 */
import { normalize, validate, type Data } from "./store";

const LOCAL_KEY = "nailclub-cloud-v1"; // { url, token, salt, key } — key = afgeleide AES-sleutel (base64)
const ITERATIONS = 310_000;

export interface CloudConfig {
  url: string;
  token: string;
  salt: string; // base64
  key: string; // base64 ruwe AES-sleutel
}

interface Envelope {
  v: 1;
  at: string;
  salt: string;
  iv: string;
  ct: string;
}

const b64 = (buf: ArrayBuffer | Uint8Array<ArrayBuffer>) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function getCloud(): CloudConfig | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? (JSON.parse(raw) as CloudConfig) : null;
  } catch {
    return null;
  }
}

export function forgetCloud() {
  localStorage.removeItem(LOCAL_KEY);
}

async function deriveRaw(password: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, base, 256);
  return new Uint8Array(bits);
}

const aesKey = (raw: Uint8Array<ArrayBuffer>, usage: KeyUsage[]) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, usage);

/** Adres opschonen: spaties weg, https:// erbij als het ontbreekt, http → https (behalve lokaal), geen slash aan het eind. */
const cleanUrl = (url: string) => {
  let u = url.trim().replace(/\s+/g, "");
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  if (/^http:\/\//i.test(u) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(u)) u = "https://" + u.slice(7);
  return u.replace(/\/+$/, "");
};
/** De back-upcode is base64: spaties en regeleinden uit kopiëren/plakken mogen er niet in. */
const cleanToken = (token: string) => token.replace(/\s+/g, "");

async function call(cfg: Pick<CloudConfig, "url" | "token">, path: string, init?: RequestInit) {
  let res: Response;
  try {
    new URL(cleanUrl(cfg.url));
  } catch {
    throw new Error("Het adres van de back-upserver klopt niet. Het moet beginnen met https:// en eindigen op .workers.dev.");
  }
  try {
    res = await fetch(cleanUrl(cfg.url) + path, {
      ...init,
      headers: { Authorization: `Bearer ${cleanToken(cfg.token)}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new Error(`Geen verbinding met ${cleanUrl(cfg.url)}. Controleer internet, of het adres precies klopt, en of een adblocker de verbinding tegenhoudt.`);
  }
  if (res.status === 401) throw new Error("Back-upcode klopt niet.");
  if (res.status === 404) throw new Error("Geen back-up gevonden.");
  if (!res.ok) throw new Error(`Back-upserver gaf een fout (${res.status}).`);
  return res;
}

/** Koppelt dit dashboard aan de back-upserver. Controleert de verbinding en slaat de afgeleide sleutel lokaal op. */
export async function connectCloud(url: string, token: string, password: string): Promise<{ latest: { at: string } | null }> {
  if (password.length < 10) throw new Error("Kies een wachtwoord van minstens 10 tekens.");
  const status = (await (await call({ url, token }, "/status")).json()) as { latest: { at: string } | null };
  // Bestaat er al een back-up, dan moet het wachtwoord daarbij passen (zelfde salt hergebruiken).
  let salt: Uint8Array<ArrayBuffer>;
  if (status.latest) {
    const env = (await (await call({ url, token }, "/backup")).json()) as Envelope;
    salt = unb64(env.salt);
    const raw = await deriveRaw(password, salt);
    await decryptEnvelope(env, raw); // gooit een fout bij een verkeerd wachtwoord
  } else {
    salt = crypto.getRandomValues(new Uint8Array(16));
  }
  const raw = await deriveRaw(password, salt);
  const cfg: CloudConfig = { url: cleanUrl(url), token: cleanToken(token), salt: b64(salt), key: b64(raw) };
  localStorage.setItem(LOCAL_KEY, JSON.stringify(cfg));
  return status;
}

async function decryptEnvelope(env: Envelope, raw: Uint8Array<ArrayBuffer>): Promise<Data> {
  try {
    const key = await aesKey(raw, ["decrypt"]);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(env.iv) }, key, unb64(env.ct));
    const data = JSON.parse(new TextDecoder().decode(plain));
    if (!validate(data)) throw new Error();
    return normalize(data);
  } catch {
    throw new Error("Wachtwoord klopt niet, of de back-up is beschadigd.");
  }
}

/** Versleutelt en uploadt de gegevens. Geeft het tijdstip terug. */
export async function pushBackup(data: Data): Promise<string> {
  const cfg = getCloud();
  if (!cfg) throw new Error("Online back-up is niet gekoppeld.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await aesKey(unb64(cfg.key), ["encrypt"]);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(JSON.stringify(data)));
  const at = new Date().toISOString();
  const env: Envelope = { v: 1, at, salt: cfg.salt, iv: b64(iv), ct: b64(ct) };
  await call(cfg, "/backup", { method: "PUT", body: JSON.stringify(env) });
  return at;
}

export async function listBackups(): Promise<{ day: string; at: string; size: number }[]> {
  const cfg = getCloud();
  if (!cfg) throw new Error("Online back-up is niet gekoppeld.");
  const res = (await (await call(cfg, "/backups")).json()) as { items: { day: string; at: string; size: number }[] };
  return res.items;
}

/** Haalt een back-up op (laatste of van een dag) en ontsleutelt met de opgeslagen sleutel. */
export async function fetchBackup(day?: string): Promise<Data> {
  const cfg = getCloud();
  if (!cfg) throw new Error("Online back-up is niet gekoppeld.");
  const env = (await (await call(cfg, day ? `/backup/${day}` : "/backup")).json()) as Envelope;
  // Een back-up kan met een andere salt gemaakt zijn (ander apparaat): dan is opnieuw koppelen nodig.
  if (env.salt !== cfg.salt) throw new Error("Deze back-up hoort bij een ander wachtwoord. Koppel opnieuw met dat wachtwoord.");
  return decryptEnvelope(env, unb64(cfg.key));
}
