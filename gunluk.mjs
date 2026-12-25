import { getStore } from '@netlify/blobs';

const yanit = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

/* Siteyi açan herkes aynı kaydı görür ve değiştirir. */
export default async (req) => {
  const key = 'ortak';
  const store = getStore({ name: 'gunluk-takip', consistency: 'strong' });

  if (req.method === 'GET') {
    const k = await store.getWithMetadata(key, { type: 'json' });
    return yanit({ data: k ? k.data : null, version: k ? k.etag : null });
  }
  if (req.method === 'POST') {
    let b;
    try { b = await req.json(); } catch { return yanit({ error: 'Geçersiz istek' }, 400); }
    const d = b && b.data;
    if (!d || !Array.isArray(d.tasks) || !Array.isArray(d.profiles)) return yanit({ error: 'Geçersiz veri' }, 400);
    const r = await store.setJSON(key, d, b.version ? { onlyIfMatch: b.version } : { onlyIfNew: true });
    return r.modified ? yanit({ version: r.etag }) : yanit({ error: 'Çakışma' }, 409);
  }
  return yanit({ error: 'Desteklenmiyor' }, 405);
};

export const config = { path: '/api/gunluk' };
