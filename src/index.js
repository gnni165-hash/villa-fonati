// Villa Fonati — Cloudflare Worker entry point.
// Serves the website and admin panel from /public, and handles the API routes.
import { json, verifyAccess } from '../lib/shared.js';
import * as publicRequest from '../functions/api/request.js';
import * as adoptions from '../functions/api/admin/adoptions/index.js';
import * as adoption from '../functions/api/admin/adoptions/[id].js';
import * as settings from '../functions/api/admin/settings.js';

const METHOD = { GET: 'Get', POST: 'Post', PUT: 'Put', PATCH: 'Patch', DELETE: 'Delete' };

function run(mod, context) {
  const fn = mod['onRequest' + (METHOD[context.request.method] || '')];
  if (!fn) return json({ ok: false, error: 'method' }, 405);
  return fn(context);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const context = { request, env, params: {}, data: {}, waitUntil: (p) => ctx.waitUntil(p) };

    // admin.villafonati.com → straight to the admin panel
    if (url.hostname.startsWith('admin.') && (path === '/' || path === '/index.html')) {
      return Response.redirect(new URL('/admin/', url), 302);
    }

    if (path === '/api/request') return run(publicRequest, context);

    if (path.startsWith('/api/admin/')) {
      const user = await verifyAccess(request, env);
      if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
      context.data.user = user;
      const rest = path.slice('/api/admin/'.length);
      if (rest === 'adoptions') return run(adoptions, context);
      if (rest === 'settings') return run(settings, context);
      const m = rest.match(/^adoptions\/([A-Za-z0-9_-]+)$/);
      if (m) {
        context.params.id = m[1];
        return run(adoption, context);
      }
      return json({ ok: false, error: 'not_found' }, 404);
    }

    if (path.startsWith('/api/')) return json({ ok: false, error: 'not_found' }, 404);
    return env.ASSETS.fetch(request);
  },
};
