// Every /api/admin/* call must come from someone signed in through Cloudflare Access.
import { json, verifyAccess } from '../../../lib/shared.js';

export async function onRequest(context) {
  const who = await verifyAccess(context.request, context.env);
  if (!who) return json({ ok: false, error: 'unauthorized' }, 401);
  context.data.user = who;
  return context.next();
}
