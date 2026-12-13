// Shared helpers for the Villa Fonati Pages Functions.

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const clean = (v, max = 200) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);

export const today = () => new Date().toISOString().slice(0, 10);

// Next adoption code for the current year: VF-2026-001, VF-2026-002, …
export async function nextCode(db) {
  const y = new Date().getFullYear();
  const row = await db
    .prepare("SELECT code FROM adoptions WHERE code LIKE ? ORDER BY code DESC LIMIT 1")
    .bind(`VF-${y}-%`)
    .first();
  const n = row ? Number(String(row.code).split('-')[2]) || 0 : 0;
  return `VF-${y}-${String(n + 1).padStart(3, '0')}`;
}

export async function insertAdoption(db, data) {
  const now = new Date().toISOString();
  for (let attempt = 0; attempt < 3; attempt++) {
    const rec = { ...data };
    rec.id = rec.id || crypto.randomUUID();
    if (!rec.code || attempt > 0) rec.code = await nextCode(db);
    rec.createdAt = rec.createdAt || now;
    rec.updatedAt = now;
    try {
      await db
        .prepare('INSERT INTO adoptions (id, code, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
        .bind(rec.id, rec.code, JSON.stringify(rec), rec.createdAt, rec.updatedAt)
        .run();
      return rec;
    } catch (e) {
      if (!/UNIQUE/i.test(String(e && e.message))) throw e;
    }
  }
  throw new Error('Could not assign a unique code');
}

// ---------- Cloudflare Access (Zero Trust) JWT check ----------
const b64urlBytes = (s) => {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

let certCache = { at: 0, keys: [] };
async function accessKeys(team) {
  if (Date.now() - certCache.at < 3600_000 && certCache.keys.length) return certCache.keys;
  const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error('Cannot load Access certs');
  const j = await r.json();
  certCache = { at: Date.now(), keys: j.keys || [] };
  return certCache.keys;
}

function cookie(request, name) {
  const c = request.headers.get('cookie') || '';
  const m = c.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? decodeURIComponent(m[1]) : null;
}

// Returns the signed-in email, or null.
export async function verifyAccess(request, env) {
  if (env.DEV_NO_AUTH === '1') return 'dev@localhost';
  const team = (env.ACCESS_TEAM_DOMAIN || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const aud = env.ACCESS_AUD || '';
  if (!team || !aud) return null;
  const token = request.headers.get('cf-access-jwt-assertion') || cookie(request, 'CF_Authorization');
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const header = b64urlJson(parts[0]);
    const payload = b64urlJson(parts[1]);
    const jwk = (await accessKeys(team)).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1])
    );
    if (!ok) return null;
    const auds = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!auds.includes(aud)) return null;
    if (payload.exp && payload.exp * 1000 < Date.now()) return null;
    if (payload.iss && payload.iss !== `https://${team}`) return null;
    return payload.email || payload.sub || 'utente';
  } catch {
    return null;
  }
}

// ---------- Email via Resend ----------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export async function notify(env, rec) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    console.log('Email not configured: RESEND_API_KEY / MAIL_FROM missing');
    return { skipped: true };
  }
  const to = (env.NOTIFY_TO || 'info@david2leather.com').split(',').map((s) => s.trim()).filter(Boolean);
  const rows = [
    ['Codice', rec.code],
    ['Nome', `${rec.firstName} ${rec.lastName}`],
    ['Email', rec.email],
    ['Telefono', rec.phone],
    ['Anni', `${rec.years} anni (${rec.tier}) · €${rec.amount}`],
    ['Nome sulla targhetta', rec.plaqueName || '—'],
    ['Orario per chiamare', `${rec.bestTime || '—'} (ora del cliente)`],
    ['Regalo', rec.gift ? 'Sì' : 'No'],
  ];
  const admin = env.ADMIN_URL ? `<p><a href="${esc(env.ADMIN_URL)}">Apri il gestionale</a></p>` : '';
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#23281A">
<h2 style="font-family:Georgia,serif;font-weight:400">Nuova richiesta di adozione</h2>
<table cellpadding="6" style="border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="color:#5B6046">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`)
    .join('')}</table>${admin}
<p style="color:#5B6046;font-size:13px">Rispondi a questa email per scrivere direttamente al cliente.</p></div>`;
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n') + (env.ADMIN_URL ? `\n\nGestionale: ${env.ADMIN_URL}` : '');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from: env.MAIL_FROM,
      to,
      reply_to: rec.email,
      subject: `Nuova adozione: ${rec.firstName} ${rec.lastName} — ${rec.years} anni`,
      html,
      text,
    }),
  });
  if (!r.ok) console.log('Resend error', r.status, await r.text());
  return { ok: r.ok };
}
