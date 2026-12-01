/**
 * Online back-up, versleuteld in de browser.
 *
 * - Sleutel: PBKDF2(SHA-256, 310.000 rondes) uit het wachtwoord van de eigenaresse + een willekeurige salt.
 * - Versleuteling: AES-GCM 256 bit. De server (Cloudflare Worker) ziet alleen versleutelde tekst.
 * - Toegang tot de server: een back-upcode (BACKUP_TOKEN) die Zenta bij de installatie instelt.
 *
 * Let op: wachtwoord kwijt = online back-ups onleesbaar. Niemand (ook Zenta niet) kan ze herstellen.
 */
import { getData, normalize, validate, type Data } from "./store";
import { b64, deriveRaw, isSessionPassword, rekey, saveCloud, sessionKey, unb64 } from "./vault";

// v2.2: de koppeling { url, token, salt, key } staat versleuteld in de kluis (lib/vault.ts) onder
// "nailclub-cloud-v1"; na het inloggen alleen in het geheugen leesbaar.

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

/** Foutmelding als de back-up op de server bij een ander wachtwoord hoort (dan kan "toch koppelen"). */
export const OTHER_PASSWORD = "De back-up op de server hoort bij een ander wachtwoord.";

let memory: CloudConfig | null = null;

/** Alleen voor de kluis: koppeling na inloggen in het geheugen zetten. */
export function setCloudMemory(cfg: CloudConfig | null) {
  memory = cfg;
}

export function getCloud(): CloudConfig | null {
  return memory;
}

export function forgetCloud() {
  saveCloud(null);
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
export async function connectCloud(url: string, token: string, password: string, force = false): Promise<{ latest: { at: string } | null }> {
  if (password.length < 10) throw new Error("Kies een wachtwoord van minstens 10 tekens.");
  const status = (await (await call({ url, token }, "/status")).json()) as { latest: { at: string } | null };
  // Bestaat er al een back-up, dan moet het wachtwoord daarbij passen (zelfde salt hergebruiken).
  // Eén wachtwoord voor inloggen en back-up.
  const session = sessionKey();
  if (!session || !(await isSessionPassword(password))) throw new Error("Gebruik hetzelfde wachtwoord als waarmee je inlogt.");
  let salt = session.salt;
  let raw = session.raw;
  if (status.latest && !force) {
    const env = (await (await call({ url, token }, "/backup")).json()) as Envelope;
    if (env.salt !== session.salt) {
      // Back-up van een ander apparaat: met die salt verder, zodat bestaande back-ups leesbaar blijven.
      raw = await deriveRaw(password, unb64(env.salt));
      salt = env.salt;
    }
    try {
      await decryptEnvelope(env, raw);
    } catch {
      throw new Error(OTHER_PASSWORD);
    }
  }
  const cfg: CloudConfig = { url: cleanUrl(url), token: cleanToken(token), salt, key: b64(raw) };
  if (salt !== session.salt) rekey(raw, salt, getData(), cfg);
  saveCloud(cfg);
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
