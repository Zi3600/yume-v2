// Cloudflare store: KV "CONTENT" for texts, R2 "IMAGES" for photos.
export const cfStore = (env) => ({
  async getContent() { return (await env.CONTENT.get('content', 'json')) || {}; },
  async setContent(obj) { await env.CONTENT.put('content', JSON.stringify(obj)); },
  async putImage(name, bytes, type) { await env.IMAGES.put(name, bytes, { httpMetadata: { contentType: type } }); },
  async getImage(name) {
    const o = await env.IMAGES.get(name);
    return o ? { body: o.body, type: o.httpMetadata?.contentType || 'image/webp' } : null;
  },
});
