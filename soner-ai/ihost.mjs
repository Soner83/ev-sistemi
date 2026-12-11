// iHost'tan YALNIZ okur (GET). Cihaz eşleştirme mevcut ihost-baglanti.js'teki cevir() ile yapılır (o dosya değiştirilmez).
import { cevir } from '../soner-smart-home-web/ihost-baglanti.js';

async function getir(taban, yol, fetchFn, zamanAsimi) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), zamanAsimi);
  try {
    const r = await fetchFn(taban + yol, { method: 'GET', signal: ctl.signal });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return j;
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'zaman aşımı' : (e.message || 'bağlantı hatası'));
  } finally { clearTimeout(t); }
}

export async function cihazlariOku({ taban, fetchFn = fetch, zamanAsimi = 8000 }) {
  const g = await getir(taban, '/panel/api/devices', fetchFn, zamanAsimi);
  if (!g || g.error !== 0 || !g.data || !Array.isArray(g.data.device_list)) {
    throw new Error(g && g.error === 401 ? 'iHost izni yok' : 'iHost beklenmeyen yanıt verdi');
  }
  return cevir(g.data.device_list);
}

export async function termostatOku({ taban, fetchFn = fetch, zamanAsimi = 8000 }) {
  try { const t = await getir(taban, '/panel/api/termostat', fetchFn, zamanAsimi); return t && t.ok ? t : null; } catch { return null; }
}
