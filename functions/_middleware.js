// On the admin subdomain (admin.yourdomain.com) the home page is the admin panel.
export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.hostname.startsWith('admin.') && (url.pathname === '/' || url.pathname === '/index.html')) {
    return Response.redirect(new URL('/admin/', url), 302);
  }
  return context.next();
}
