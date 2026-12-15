/**
 * POST /api/product-access — the gate form of /product/access.html posts here.
 *
 * Checks the personal-link invite (it must match the email) and the access code, then sets:
 *   pa  HttpOnly signed cookie that middleware.js verifies on every /product/ request
 *   pv  readable cookie with name and email domain, so the presentation can greet the visitor
 * Each attempt (granted or not) is written to the function log: Vercel → Project → Logs,
 * filter "product-access".
 *
 * Env (Vercel → Project → Settings → Environment Variables):
 *   PRODUCT_PASSWORD  the access code you give the client
 *   PRODUCT_SECRET    long random string used to sign the cookie (same one middleware uses)
 */
const DAYS = 21;

const bytesToB64url = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

async function sign(payload, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return bytesToB64url(new Uint8Array(sig));
}

// Same invite as middleware.js: HMAC of the email, first 22 chars
async function inviteFor(email, secret) {
  return (await sign('invite:' + email.trim().toLowerCase(), secret)).slice(0, 22);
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

// Compare digests, so the time taken does not depend on how much of the code matched
async function sameCode(a, b) {
  const h = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

const clean = (v, max) =>
  String(v || '')
    .replace(/[\u0000-\u001f<>]/g, '')
    .trim()
    .slice(0, max);

const back = (request, query) =>
  new Response(null, {
    status: 303,
    headers: {
      Location: new URL('/product/access.html' + query, request.url).toString(),
      'Cache-Control': 'no-store',
    },
  });

export async function POST(request) {
  const { PRODUCT_PASSWORD, PRODUCT_SECRET } = process.env;
  if (!PRODUCT_PASSWORD || !PRODUCT_SECRET) {
    console.error('product-access: PRODUCT_PASSWORD / PRODUCT_SECRET not set');
    return back(request, '?e=config');
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return back(request, '?e=1');
  }
  const name = clean(form.get('name'), 80);
  const email = clean(form.get('email'), 120).toLowerCase();
  const validEmail = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
  // Company shown in the greeting: the email domain (marketer.com)
  const company = validEmail ? email.split('@')[1] : '';
  const code = String(form.get('code') || '');
  const invite = String(form.get('i') || '');
  const invited =
    validEmail && (invite === (await inviteFor(email, PRODUCT_SECRET)) || (await legacyEmail(email)));
  const ok = Boolean(name && invited) && (await sameCode(code, PRODUCT_PASSWORD));

  console.log(
    JSON.stringify({
      event: 'product-access',
      granted: ok,
      name,
      email,
      invited,
      at: new Date().toISOString(),
      country: request.headers.get('x-vercel-ip-country') || '',
      ua: (request.headers.get('user-agent') || '').slice(0, 160),
    }),
  );

  if (!ok) return back(request, '?' + new URLSearchParams({ e: '1', i: invite, name, email }));

  const exp = Date.now() + DAYS * 864e5;
  const payload = bytesToB64url(new TextEncoder().encode(JSON.stringify({ v: 2, n: name, e: email, exp })));
  const token = `${payload}.${await sign(payload, PRODUCT_SECRET)}`;
  const age = DAYS * 86400;

  const headers = new Headers({
    Location: new URL('/product/', request.url).toString(),
    'Cache-Control': 'no-store',
  });
  headers.append('Set-Cookie', `pa=${token}; Path=/product; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`);
  headers.append(
    'Set-Cookie',
    `pv=${encodeURIComponent(JSON.stringify({ n: name, c: company }))}; Path=/product; Max-Age=${age}; Secure; SameSite=Lax`,
  );
  return new Response(null, { status: 303, headers });
}
