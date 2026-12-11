// SONER AI — salt okunur servis. Yalnız 127.0.0.1, yalnız GET.
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { yukle } from './config.mjs';
import { cihazlariOku, termostatOku } from './ihost.mjs';
import { cevapla } from './soru.mjs';
import { aiOlustur } from './ai.mjs';

export function sunucuOlustur({ config, fetchFn = fetch, aiFn }) {
  const ai = aiOlustur({ apiKey: config.apiKey, baseUrl: config.aiBaseUrl, model: config.aiModel, gunlukLimit: config.gunlukLimit, veriDizini: config.veriDizini, fetchFn: aiFn || fetchFn });
  let onbellek = { cihazlar: null, termostat: null, zaman: 0, hata: null };
  async function oku() {
    if (onbellek.cihazlar && Date.now() - onbellek.zaman < 10000) return { ...onbellek, bayat: false };
    try {
      const cihazlar = await cihazlariOku({ taban: config.ihostTaban, fetchFn });
      const termostat = await termostatOku({ taban: config.ihostTaban, fetchFn });
      onbellek = { cihazlar, termostat, zaman: Date.now(), hata: null };
      return { ...onbellek, bayat: false };
    } catch (e) { onbellek.hata = e.message; return { ...onbellek, bayat: !!onbellek.cihazlar }; }
  }
  const json = (res, kod, o) => { res.writeHead(kod, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };

  return http.createServer(async (req, res) => {
    if (req.method !== 'GET') return json(res, 405, { hata: 'Yalnızca GET' });
    const u = new URL(req.url, 'http://x');
    try {
      if (u.pathname === '/saglik') return json(res, 200, { ok: true, ai: { kullanilabilir: ai.kullanilabilir, neden: ai.neden } });
      if (u.pathname === '/durum') { const o = await oku(); return json(res, 200, { cihazSayisi: o.cihazlar ? o.cihazlar.length : 0, baglanti: o.hata ? 'kopuk' : 'bagli', hata: o.hata, bayat: o.bayat, sonOkuma: o.zaman ? new Date(o.zaman).toISOString() : null }); }
      if (u.pathname === '/soru') {
        const soru = u.searchParams.get('q') || '';
        const o = await oku();
        if (!o.cihazlar) return json(res, 200, { cevap: `iHost'a şu an ulaşamıyorum: ${o.hata}`, niyet: null, kaynak: 'hata', bayat: false });
        const k = cevapla(soru, o.cihazlar, o.termostat);
        const bayatNot = o.bayat ? ` (Dikkat: iHost'a ulaşamadım, son bilinen veri: ${new Date(o.zaman).toLocaleTimeString('tr-TR')})` : '';
        if (k.bulundu || k.niyet === 'komut_reddedildi' || !ai.kullanilabilir) return json(res, 200, { cevap: k.cevap + bayatNot, niyet: k.niyet, kaynak: 'kural', bayat: o.bayat });
        try { return json(res, 200, { cevap: (await ai.sor(soru, o.cihazlar)) + bayatNot, niyet: k.niyet, kaynak: 'ai', bayat: o.bayat }); }
        catch (e) { return json(res, 200, { cevap: `${k.cevap} (AI şu an yok: ${e.message})${bayatNot}`, niyet: k.niyet, kaynak: 'kural-ai-yok', bayat: o.bayat }); }
      }
      json(res, 404, { hata: 'Bulunamadı' });
    } catch (e) { json(res, 500, { hata: e.message }); }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = yukle();
  sunucuOlustur({ config }).listen(config.port, '127.0.0.1', () => console.log(`SONER AI http://127.0.0.1:${config.port} (salt okunur)`));
}
