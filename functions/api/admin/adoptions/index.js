import { json, insertAdoption } from '../../../../lib/shared.js';

export async function onRequestGet({ env }) {
  const { results } = await env.DB.prepare('SELECT id, data FROM adoptions ORDER BY code DESC').all();
  return json({ ok: true, rows: results.map((r) => ({ ...JSON.parse(r.data), id: r.id })) });
}

export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== 'object') return json({ ok: false, error: 'bad_request' }, 400);
  delete b.id;
  const rec = await insertAdoption(env.DB, b);
  return json({ ok: true, row: rec });
}
