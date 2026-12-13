import { json } from '../../../../lib/shared.js';

async function load(env, id) {
  const r = await env.DB.prepare('SELECT data FROM adoptions WHERE id = ?').bind(id).first();
  return r ? JSON.parse(r.data) : null;
}
async function save(env, id, rec) {
  rec.id = id;
  rec.updatedAt = new Date().toISOString();
  await env.DB.prepare('UPDATE adoptions SET code = ?, data = ?, updated_at = ? WHERE id = ?')
    .bind(rec.code, JSON.stringify(rec), rec.updatedAt, id).run();
  return rec;
}

// Replace the whole record (from the edit form).
export async function onRequestPut({ request, env, params }) {
  const old = await load(env, params.id);
  if (!old) return json({ ok: false, error: 'not_found' }, 404);
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== 'object') return json({ ok: false, error: 'bad_request' }, 400);
  const rec = { ...b, code: b.code || old.code, createdAt: old.createdAt };
  try {
    return json({ ok: true, row: await save(env, params.id, rec) });
  } catch (e) {
    return json({ ok: false, error: /UNIQUE/i.test(String(e.message)) ? 'code_taken' : 'db' }, 409);
  }
}

// Merge a few fields (e.g. certSent, shipped[2026]).
export async function onRequestPatch({ request, env, params }) {
  const old = await load(env, params.id);
  if (!old) return json({ ok: false, error: 'not_found' }, 404);
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== 'object') return json({ ok: false, error: 'bad_request' }, 400);
  const rec = { ...old, ...b };
  if (b.shipped && typeof b.shipped === 'object') rec.shipped = { ...(old.shipped || {}), ...b.shipped };
  return json({ ok: true, row: await save(env, params.id, rec) });
}

export async function onRequestDelete({ env, params }) {
  await env.DB.prepare('DELETE FROM adoptions WHERE id = ?').bind(params.id).run();
  return json({ ok: true });
}
