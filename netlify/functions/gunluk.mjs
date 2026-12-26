import { getStore } from '@netlify/blobs';
import { createHash, timingSafeEqual } from 'node:crypto';

const yanit = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });

/* "W/" ön ekli (zayıf) etiket koşullu yazmada hiç eşleşmez; ön ek atılır. */
const guclu = (etag) => (etag ? etag.replace(/^W\//, '') : null);

/* Şifreyi bilen herkes aynı kaydı görür ve değiştirir. */
const ozet = (s) => createHash('sha256').update(s).digest();

/* Şifre Netlify'daki SIFRE ortam değişkeninden okunur; tanımlı değilse kayıtlar kapalı kalır. */
const yetki = (req) => {
  const sifre = process.env.SIFRE || '';
  if (sifre.length < 8) return yanit({ error: 'SIFRE ayarı yok ya da 8 karakterden kısa' }, 503);
  let gelen = '';
  try { gelen = decodeURIComponent(req.headers.get('x-sifre') || ''); } catch {}
  return timingSafeEqual(ozet(gelen), ozet(sifre)) ? null : yanit({ error: 'Şifre hatalı' }, 401);
};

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
    return yetki(req) || await isle(req);
  } catch (e) {
    console.error(e);
    return yanit({ error: 'Depolama hatası: ' + e.message }, 500);
  }
};

export const config = { path: '/api/gunluk' };
