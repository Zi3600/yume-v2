const enc = new TextEncoder();

async function hmac(secret, data) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, enc.encode(data));
  return [...new Uint8Array(s)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function safeEq(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function passwordOk(env, given) {
  if (!env.ADMIN_PASSWORD || !env.SESSION_SECRET) return false;
  return safeEq(await hmac(env.SESSION_SECRET, String(given)), await hmac(env.SESSION_SECRET, env.ADMIN_PASSWORD));
}

export async function makeToken(env) {
  const exp = Date.now() + 30 * 864e5;
  return `${exp}.${await hmac(env.SESSION_SECRET, String(exp))}`;
}

export async function isAdmin(req, env) {
  if (!env.SESSION_SECRET) return false;
  const m = /(?:^|;\s*)sid=([^;]+)/.exec(req.headers.get('cookie') || '');
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || +exp < Date.now()) return false;
  return safeEq(sig, await hmac(env.SESSION_SECRET, exp));
}

export function cookie(token, secure, maxAge = 30 * 86400) {
  return `sid=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
}
