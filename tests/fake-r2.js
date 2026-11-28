// A tiny stand-in for a Cloudflare R2 bucket (put/get/delete), for tests and the dev server.
export function fakeR2() {
  const objects = new Map();
  return {
    objects,
    async put(key, value) { objects.set(key, new Uint8Array(value instanceof ArrayBuffer ? value : await new Response(value).arrayBuffer())); },
    async get(key) { const v = objects.get(key); return v ? { body: v, async arrayBuffer() { return v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength); } } : null; },
    async delete(key) { objects.delete(key); },
  };
}
