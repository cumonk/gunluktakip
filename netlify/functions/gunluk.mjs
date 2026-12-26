import { getStore } from '@netlify/blobs';

const yanit = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

/* "W/" ön ekli (zayıf) etiket koşullu yazmada hiç eşleşmez; ön ek atılır. */
const guclu = (etag) => (etag ? etag.replace(/^W\//, '') : null);

/* Siteyi açan herkes aynı kaydı görür ve değiştirir. */
const isle = async (req) => {
  const key = 'ortak';
  const store = getStore({ name: 'gunluk-takip', consistency: 'strong' });

  if (req.method === 'GET') {
    const k = await store.getWithMetadata(key, { type: 'json' });
    if (!k) return yanit({ data: null, version: null });
    const etag = guclu(k.etag || (await store.getMetadata(key))?.etag);
    if (!etag) return yanit({ error: 'Kayıt sürümü okunamadı' }, 500);
    return yanit({ data: k.data, version: etag });
  }
  if (req.method === 'POST') {
    let b;
    try { b = await req.json(); } catch { return yanit({ error: 'Geçersiz istek' }, 400); }
    const d = b && b.data;
    if (!d || !Array.isArray(d.tasks) || !Array.isArray(d.profiles)) return yanit({ error: 'Geçersiz veri' }, 400);
    const r = await store.setJSON(key, d, b.version ? { onlyIfMatch: b.version } : { onlyIfNew: true });
    return r.modified ? yanit({ version: guclu(r.etag) }) : yanit({ error: 'Çakışma' }, 409);
  }
  return yanit({ error: 'Desteklenmiyor' }, 405);
};

export default async (req) => {
  try {
    return await isle(req);
  } catch (e) {
    console.error(e);
    return yanit({ error: 'Depolama hatası: ' + e.message }, 500);
  }
};

export const config = { path: '/api/gunluk' };
