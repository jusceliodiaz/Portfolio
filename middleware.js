/**
 * Vercel Routing Middleware: guards the private product presentation (/product/).
 *
 * Only the client's personal link opens anything here. The link carries an invite
 * (?i=…&email=…) signed for that one email; /product/access.html answers 404 without it.
 * After the access code is entered, api/product-access.mjs sets a signed cookie, and every
 * other request under /product/ (page, css, js, images) needs that cookie, or it is a 404.
 * Make a new link with: node tools/product-invite.cjs <email> "<name>" (needs PRODUCT_SECRET).
 *
 * Env (Vercel → Project → Settings → Environment Variables):
 *   PRODUCT_SECRET    long random string used to sign the cookie (fails closed if missing)
 *
 * Local `npm run dev` (serve) does not run middleware: the page opens without the gate there.
 */
// Node.js runtime: same environment variables as the API function (Edge did not see PRODUCT_SECRET)
export const config = { matcher: ['/product', '/product/:path*'], runtime: 'nodejs' };

// Gate switch: false = /product/ is open to anyone with the link (no login screen).
// Set to true (and redeploy) to require the personal link and the access code again.
const GATE_ON = true;

const GATE = '/product/access.html';
// Bump to sign everyone out (cookies issued with another version stop working)
const COOKIE_V = 2;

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
    return data.v === COOKIE_V && typeof data.exp === 'number' && data.exp > Date.now();
  } catch {
    return false;
  }
}

const bytesToB64url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

// Invite in the personal link: HMAC of the email, so a link only works for the email it was made for
async function inviteFor(email, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode('invite:' + email.trim().toLowerCase()),
  );
  return bytesToB64url(new Uint8Array(sig)).slice(0, 22);
}

// Links already sent without an invite (?name=…&email=…): the email itself opens the gate.
// Stored as SHA-256, so the address is not written in the repo. Remove a line to close that link.
const LEGACY_EMAILS = new Set([
  '142d93768dc7f7c93ba74d5463cf01b9b8cc802282f1dd4275e7e4e95113d140', // link sent 2026-12-15
]);
async function legacyEmail(email) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()));
  return LEGACY_EMAILS.has([...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''));
}

const notFound = () =>
  new Response(
    '<!doctype html><meta charset="utf-8"><title>Not found</title><p style="font:16px system-ui;padding:40px">Not found.</p>',
    {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
      },
    },
  );

export default async function middleware(request) {
  const url = new URL(request.url);
  if (!GATE_ON) {
    // Gate off: the login screen sends visitors straight to the presentation
    if (url.pathname === '/product/access.html') return Response.redirect(new URL('/product/', url), 302);
    return;
  }
  const secret = process.env.PRODUCT_SECRET;

  if (url.pathname === GATE) {
    const email = url.searchParams.get('email') || '';
    const invite = url.searchParams.get('i') || '';
    // The link already sent opens the gate even if the secret is missing; the API still checks the code
    if (email && (await legacyEmail(email))) return;
    if (secret && email && invite && invite === (await inviteFor(email, secret))) return;
    return notFound();
  }
  if (!secret) return notFound();

  const cookie = request.headers.get('cookie') || '';
  const token = cookie.match(/(?:^|;\s*)pa=([^;]+)/)?.[1];
  if (await validToken(token, secret)) return;
  return notFound();
}
