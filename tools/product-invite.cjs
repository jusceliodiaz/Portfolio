/**
 * Make the personal link for /product/ (the only way in).
 *   PRODUCT_SECRET=... node tools/product-invite.cjs sebastian@marketer.com "Sebastian Adams"
 * PRODUCT_SECRET must be the same value as in Vercel. The link only works for that email;
 * the client still needs the access code (PRODUCT_PASSWORD).
 */
const crypto = require('crypto');
const [email, name = ''] = process.argv.slice(2);
const secret = process.env.PRODUCT_SECRET;
if (!email || !secret) {
  console.error('usage: PRODUCT_SECRET=... node tools/product-invite.cjs <email> "<name>"');
  process.exit(1);
}
const e = email.trim().toLowerCase();
const invite = crypto
  .createHmac('sha256', secret)
  .update('invite:' + e)
  .digest('base64url')
  .slice(0, 22);
const q = new URLSearchParams({ i: invite, name, email: e });
console.log(`https://www.schmidtjd.com/product/access.html?${q}`);
