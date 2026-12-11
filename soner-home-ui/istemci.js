// SONER SMART HOME — iHost (Node-RED) sürümü için tarayıcı tarafı veri katmanı. YALNIZ GET.
// Yerel sunucu (sunucu.mjs) yerine, aynı kaynaktaki mevcut /panel/api/devices ve /panel/api/termostat okunur;
// özet ve soru-cevap tarayıcıda aynı oda.mjs / soru.mjs / ozet.mjs ile hesaplanır. Cihaz komutu YOK.
import { cevir } from './ihost-baglanti.js';
import { ozetle } from './ozet.mjs';
import { cevapla as cevapKural } from './soru.mjs';

const ONBELLEK_MS = 10000;
let onb = { cihazlar: null, termostat: null, zaman: 0, hata: null };

async function getir(yol, zamanAsimi = 8000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), zamanAsimi);
  try {
    const r = await fetch(yol, { method: 'GET', cache: 'no-store', signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } catch (e) { throw new Error(e.name === 'AbortError' ? 'zaman aşımı' : (e.message || 'bağlantı hatası')); }
  finally { clearTimeout(t); }
}

async function oku() {
  if (onb.cihazlar && Date.now() - onb.zaman < ONBELLEK_MS) return { ...onb, bayat: false };
  try {
    const g = await getir('/panel/api/devices');
    if (!g || g.error !== 0 || !g.data || !Array.isArray(g.data.device_list)) throw new Error('iHost beklenmeyen yanıt verdi');
    const cihazlar = cevir(g.data.device_list);
    let termostat = null; try { const t = await getir('/panel/api/termostat'); termostat = t && t.ok ? t : null; } catch { /* kombi yoksa sorun değil */ }
    onb = { cihazlar, termostat, zaman: Date.now(), hata: null };
    return { ...onb, bayat: false };
  } catch (e) { onb.hata = e.message; return { ...onb, bayat: !!onb.cihazlar }; }
}

export async function ozet() {
  const o = await oku();
  if (!o.cihazlar) return { baglanti: 'kopuk', hata: o.hata };
  return { baglanti: 'bagli', ...ozetle(o.cihazlar, { bayat: o.bayat, sonOkuma: o.zaman ? new Date(o.zaman).toISOString() : null, hata: o.hata }) };
}
export async function soru(q) {
  const o = await oku();
  if (!o.cihazlar) return { cevap: `iHost'a şu an ulaşamıyorum: ${o.hata}`, niyet: null, kaynak: 'hata' };
  const k = cevapKural(q || '', o.cihazlar, o.termostat);
  return { cevap: k.cevap + (o.bayat ? " (Dikkat: iHost'a ulaşamadım, son bilinen veri.)" : ''), niyet: k.niyet, kaynak: 'kural' };
}
