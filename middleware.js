/**
 * Vercel Routing Middleware: guards the private product presentation (/product/).
 *
 * Every request under /product/ (page, css, js, images) needs a valid signed cookie,
 * set by api/product-access.mjs after the visitor enters name, company and the access
 * code. Without it the visitor is sent to the public gate, /product/access.html.
 *
 * Env (Vercel → Project → Settings → Environment Variables):
 *   PRODUCT_SECRET    long random string used to sign the cookie (fails closed if missing)
 *
 * Local `npm run dev` (serve) does not run middleware: the page opens without the gate there.
 */
export const config = { matcher: ['/product', '/product/:path*'] };

// Gate switch: false = /product/ is open to anyone with the link (no login screen).
// Set to true (and redeploy) to require name, company and access code again.
const GATE_ON = true;

const PUBLIC = new Set(['/product/access.html']);

const b64urlToBytes = (s) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function validToken(token, secret) {
  if (!token || !secret) return false;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return false;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify('HMAC', key, b64urlToBytes(sig), new TextEncoder().encode(payload));
    if (!ok) return false;
    const data = JSON.parse(new TextDecoder().decode(b64urlToBytes(payload)));
    return typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}

export default async function middleware(request) {
  const url = new URL(request.url);
  if (!GATE_ON) {
    // Gate off: the login screen sends visitors straight to the presentation
    if (url.pathname === '/product/access.html') return Response.redirect(new URL('/product/', url), 302);
    return;
  }
  if (PUBLIC.has(url.pathname)) return;

  const cookie = request.headers.get('cookie') || '';
  const token = cookie.match(/(?:^|;\s*)pa=([^;]+)/)?.[1];
  if (await validToken(token, process.env.PRODUCT_SECRET)) return;

  // Assets get a plain 401; the page itself goes to the gate
  if (/\.(webp|jpe?g|png|avif|mp4|css|js)$/i.test(url.pathname)) {
    return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  return Response.redirect(new URL('/product/access.html', url), 302);
}
