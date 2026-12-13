import { json } from '../../../lib/shared.js';

export async function onRequestGet({ env, data }) {
  const r = await env.DB.prepare("SELECT data FROM settings WHERE key = 'main'").first();
  return json({ ok: true, settings: r ? JSON.parse(r.data) : {}, user: data.user });
}

export async function onRequestPut({ request, env }) {
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== 'object') return json({ ok: false, error: 'bad_request' }, 400);
  await env.DB.prepare("INSERT INTO settings (key, data) VALUES ('main', ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data")
    .bind(JSON.stringify(b)).run();
  return json({ ok: true });
}
