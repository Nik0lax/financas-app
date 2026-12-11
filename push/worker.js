// Servidor de avisos com o app fechado (Web Push) do Meu Financeiro — Cloudflare Worker.
// Não guarda dados financeiros nem senhas: o app envia a lista dos próximos avisos
// ({at, title, body, tag, badge}) e este Worker só os dispara na hora marcada.
// As chaves VAPID são criadas na primeira chamada e ficam só no KV desta conta.

const MAX_ITEMS = 120, LATE_MS = 6 * 3600e3, SUBJECT = "https://nik0lax.github.io/financas-app/";
const enc = new TextEncoder();
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length } return o };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", ...CORS } });

async function vapid(env) {
  let v = await env.SUBS.get("vapid", "json");
  if (!v) {
    const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    v = { priv: await crypto.subtle.exportKey("jwk", k.privateKey), pub: b64u(await crypto.subtle.exportKey("raw", k.publicKey)) };
    await env.SUBS.put("vapid", JSON.stringify(v));
  }
  return v;
}
async function idOf(endpoint) { return "s:" + b64u(await crypto.subtle.digest("SHA-256", enc.encode(endpoint))) }
function validSub(s) {
  try { const u = new URL(s.endpoint); return u.protocol === "https:" && unb64u(s.keys.p256dh).length === 65 && unb64u(s.keys.auth).length === 16 } catch (e) { return false }
}
const clip = (x, n) => String(x ?? "").slice(0, n);

// Criptografia do conteúdo (RFC 8291, aes128gcm)
async function encrypt(sub, text) {
  const ua = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
  const as = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", as.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, as.privateKey, 256));
  const hkdf = async (salt, ikm, info, bytes) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info },
    await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), bytes * 8));
  const ikm = await hkdf(auth, shared, cat(enc.encode("WebPush: info\0"), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(enc.encode(text), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([65]), asPub, ct);
}
async function jwt(env, aud) {
  const v = await vapid(env);
  const key = await crypto.subtle.importKey("jwk", v.priv, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SUBJECT })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head + "." + body));
  return { t: head + "." + body + "." + b64u(sig), k: v.pub };
}
async function send(env, sub, msg) {
  const { t, k } = await jwt(env, new URL(sub.endpoint).origin);
  const r = await fetch(sub.endpoint, { method: "POST", body: await encrypt(sub, JSON.stringify(msg)),
    headers: { Authorization: `vapid t=${t}, k=${k}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "43200", Urgency: "normal" } });
  return r.status;
}

async function run(env, now = Date.now()) {
  let cursor, sent = 0;
  do {
    const l = await env.SUBS.list({ prefix: "s:", cursor });
    for (const { name } of l.keys) {
      const rec = await env.SUBS.get(name, "json"); if (!rec) continue;
      const due = rec.items.filter(i => i.at <= now), keep = rec.items.filter(i => i.at > now);
      if (!due.length) continue;
      let gone = false;
      for (const i of due.filter(i => now - i.at < LATE_MS)) {
        const s = await send(env, rec.sub, { title: i.title, body: i.body, tag: i.tag, badge: i.badge });
        if (s === 404 || s === 410) { gone = true; break }
        sent++;
      }
      if (gone) await env.SUBS.delete(name); else await env.SUBS.put(name, JSON.stringify({ ...rec, items: keep }));
    }
    cursor = l.list_complete ? null : l.cursor;
  } while (cursor);
  return sent;
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    const p = new URL(req.url).pathname;
    try {
      if (req.method === "GET" && p === "/vapid") return json({ key: (await vapid(env)).pub });
      if (req.method !== "POST") return json({ ok: true, app: "financas-push" });
      const b = await req.json();
      if (!b || !b.sub || !validSub(b.sub)) return json({ error: "inscrição inválida" }, 400);
      const sub = { endpoint: b.sub.endpoint, keys: { p256dh: b.sub.keys.p256dh, auth: b.sub.keys.auth } }, id = await idOf(sub.endpoint);
      if (p === "/unsub") { await env.SUBS.delete(id); return json({ ok: true }) }
      if (p === "/sub") {
        const items = (Array.isArray(b.items) ? b.items : []).slice(0, MAX_ITEMS)
          .filter(i => Number.isFinite(i.at))
          .map(i => ({ at: i.at, title: clip(i.title, 80), body: clip(i.body, 160), tag: clip(i.tag, 60), badge: Math.max(0, Math.min(99, i.badge | 0)) }));
        await env.SUBS.put(id, JSON.stringify({ sub, items, upd: Date.now() }));
        if (b.test) await send(env, sub, { title: "Avisos com o app fechado ativados", body: "Você vai receber os lembretes mesmo com o app fechado.", tag: "on" });
        return json({ ok: true, n: items.length });
      }
      return json({ error: "rota desconhecida" }, 404);
    } catch (e) { return json({ error: String(e.message || e) }, 500) }
  },
  async scheduled(ev, env, ctx) { ctx.waitUntil(run(env)) },
  _run: run, _encrypt: encrypt
};
