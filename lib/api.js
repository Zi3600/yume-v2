import { isAdmin, passwordOk, makeToken, cookie } from './auth.js';

const json = (o, status = 200, headers = {}) =>
  new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

const TYPES = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png' };
const LISTS = { menu_main: 'groups', list_workshops: 'workshops', list_gallery: 'photos' };

/** store: { getContent(), setContent(obj), putImage(name, bytes, type), getImage(name) } */
export async function handle(req, env, store) {
  const url = new URL(req.url);
  const p = url.pathname;
  const secure = url.protocol === 'https:';

  if (p.startsWith('/u/') && req.method === 'GET') {
    const img = await store.getImage(p.slice(3));
    if (!img) return new Response('Not found', { status: 404 });
    return new Response(img.body, { headers: { 'content-type': img.type, 'cache-control': 'public, max-age=31536000, immutable' } });
  }

  if (p === '/api/content' && req.method === 'GET') return json(await store.getContent());
  if (p === '/api/me') return json({ admin: await isAdmin(req, env) });

  if (p === '/api/login' && req.method === 'POST') {
    const body = await req.json().catch(() => ({}));
    if (!(await passwordOk(env, body.password ?? ''))) return json({ error: 'nope' }, 401);
    return json({ ok: true }, 200, { 'set-cookie': cookie(await makeToken(env), secure) });
  }
  if (p === '/api/logout' && req.method === 'POST') return json({ ok: true }, 200, { 'set-cookie': cookie('', secure, 0) });

  if (p === '/api/save' && req.method === 'PUT') {
    if (!(await isAdmin(req, env))) return json({ error: 'auth' }, 401);
    const { key, value } = await req.json().catch(() => ({}));
    if (!/^[a-z0-9_]{1,60}$/.test(key || '') || typeof value !== 'string') return json({ error: 'bad' }, 400);
    if (LISTS[key]) {
      let m; try { m = JSON.parse(value); } catch {}
      if (value.length > 200000 || !m || !Array.isArray(m[LISTS[key]])) return json({ error: 'bad' }, 400);
    } else if (value.length > 5000) return json({ error: 'bad' }, 400);
    if (key.endsWith('_img') && !/^\/(u|img)\/[\w.-]+$/.test(value)) return json({ error: 'bad' }, 400);
    const c = await store.getContent();
    c[key] = value;
    await store.setContent(c);
    return json({ ok: true });
  }

  if (p === '/api/upload' && req.method === 'POST') {
    if (!(await isAdmin(req, env))) return json({ error: 'auth' }, 401);
    const type = (req.headers.get('content-type') || '').split(';')[0];
    if (!TYPES[type]) return json({ error: 'type' }, 415);
    const bytes = await req.arrayBuffer();
    if (bytes.byteLength > 4 * 1024 * 1024) return json({ error: 'size' }, 413);
    const name = `${crypto.randomUUID()}.${TYPES[type]}`;
    await store.putImage(name, bytes, type);
    return json({ url: `/u/${name}` });
  }

  return new Response('Not found', { status: 404 });
}
