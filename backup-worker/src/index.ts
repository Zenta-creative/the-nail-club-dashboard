/**
 * The Nail Club — online back-up (Cloudflare Worker + KV)
 *
 * De Worker bewaart alleen VERSLEUTELDE back-ups. Het dashboard versleutelt in de browser
 * met het wachtwoord van de eigenaresse (AES-GCM); de sleutel komt nooit hier.
 *
 * Endpoints (allemaal met header  Authorization: Bearer <BACKUP_TOKEN>):
 *   GET  /status            → { ok, latest: { at, size } | null }
 *   PUT  /backup            → slaat op als "latest" + dagsnapshot "day:YYYY-MM-DD" (90 dagen bewaard)
 *   GET  /backup            → laatste back-up
 *   GET  /backups           → lijst dagsnapshots [{ day, at, size }]
 *   GET  /backup/YYYY-MM-DD → back-up van die dag
 */

export interface Env {
  BACKUPS: KVNamespace;
  BACKUP_TOKEN: string; // secret: wrangler secret put BACKUP_TOKEN
  ALLOWED_ORIGINS: string; // komma-gescheiden, bv. "https://the-nail-club.onrender.com"
}

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB is ruim voor jaren salondata
const SNAPSHOT_TTL = 60 * 60 * 24 * 90; // 90 dagen

interface Envelope {
  v: 1;
  at: string; // ISO-tijd van de back-up
  salt: string; // base64, voor sleutelafleiding uit het wachtwoord
  iv: string; // base64
  ct: string; // base64 versleutelde inhoud
}

function cors(origin: string | null, env: Env): Record<string, string> {
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const ok = origin && (allowed.includes(origin) || allowed.includes("*"));
  return {
    "Access-Control-Allow-Origin": ok ? origin! : allowed[0] ?? "",
    "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

/** Vergelijking in constante tijd, zodat de code niet te raden is via timing. */
async function tokenOk(header: string | null, secret: string) {
  if (!header?.startsWith("Bearer ") || !secret) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(header.slice(7))),
    crypto.subtle.digest("SHA-256", enc.encode(secret)),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

function isEnvelope(o: unknown): o is Envelope {
  if (!o || typeof o !== "object") return false;
  const e = o as Record<string, unknown>;
  return e.v === 1 && typeof e.at === "string" && typeof e.salt === "string" && typeof e.iv === "string" && typeof e.ct === "string";
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const h = cors(req.headers.get("Origin"), env);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: h });
    if (!(await tokenOk(req.headers.get("Authorization"), env.BACKUP_TOKEN))) return json({ error: "unauthorized" }, 401, h);

    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (req.method === "GET" && path === "/status") {
      const meta = await env.BACKUPS.getWithMetadata<{ at: string; size: number }>("latest", "text");
      return json({ ok: true, latest: meta.value ? meta.metadata ?? null : null }, 200, h);
    }

    if (req.method === "PUT" && path === "/backup") {
      const text = await req.text();
      if (text.length > MAX_BYTES) return json({ error: "too_large" }, 413, h);
      let env1: unknown;
      try {
        env1 = JSON.parse(text);
      } catch {
        return json({ error: "invalid_json" }, 400, h);
      }
      if (!isEnvelope(env1)) return json({ error: "invalid_backup" }, 400, h);
      const meta = { at: env1.at, size: text.length };
      const day = env1.at.slice(0, 10);
      await env.BACKUPS.put("latest", text, { metadata: meta });
      await env.BACKUPS.put(`day:${day}`, text, { metadata: meta, expirationTtl: SNAPSHOT_TTL });
      return json({ ok: true, ...meta }, 200, h);
    }

    if (req.method === "GET" && path === "/backup") {
      const text = await env.BACKUPS.get("latest", "text");
      return text ? new Response(text, { headers: { ...h, "Content-Type": "application/json" } }) : json({ error: "not_found" }, 404, h);
    }

    if (req.method === "GET" && path === "/backups") {
      const list = await env.BACKUPS.list<{ at: string; size: number }>({ prefix: "day:" });
      const items = list.keys
        .map((k) => ({ day: k.name.slice(4), at: k.metadata?.at ?? "", size: k.metadata?.size ?? 0 }))
        .sort((a, b) => b.day.localeCompare(a.day));
      return json({ ok: true, items }, 200, h);
    }

    const m = path.match(/^\/backup\/(\d{4}-\d{2}-\d{2})$/);
    if (req.method === "GET" && m) {
      const text = await env.BACKUPS.get(`day:${m[1]}`, "text");
      return text ? new Response(text, { headers: { ...h, "Content-Type": "application/json" } }) : json({ error: "not_found" }, 404, h);
    }

    return json({ error: "not_found" }, 404, h);
  },
};
