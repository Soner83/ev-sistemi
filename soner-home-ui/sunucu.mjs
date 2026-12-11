// SONER SMART HOME arayüz sunucusu — salt okunur. Yalnız 127.0.0.1, yalnız GET. Cihaz komutu YOK.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { yukle } from '../soner-ai/config.mjs';
import { cihazlariOku, termostatOku } from '../soner-ai/ihost.mjs';
import { cevapla } from './soru.mjs';
import { ozetle } from './ozet.mjs';

const KLASOR = path.dirname(fileURLToPath(import.meta.url));
const OZET_ONBELLEK_MS = 10000;

export function sunucuOlustur({ config, fetchFn = fetch, sahteCihazlar = null }) {
  let onb = { cihazlar: null, termostat: null, zaman: 0, hata: null };
  async function oku() {
    if (sahteCihazlar) return { cihazlar: sahteCihazlar, termostat: null, zaman: Date.now(), hata: null, bayat: false };
    if (onb.cihazlar && Date.now() - onb.zaman < OZET_ONBELLEK_MS) return { ...onb, bayat: false };
    try {
      const cihazlar = await cihazlariOku({ taban: config.ihostTaban, fetchFn });
      const termostat = await termostatOku({ taban: config.ihostTaban, fetchFn });
      onb = { cihazlar, termostat, zaman: Date.now(), hata: null };
      return { ...onb, bayat: false };
    } catch (e) { onb.hata = e.message; return { ...onb, bayat: !!onb.cihazlar }; }
  }
  const json = (res, kod, o) => { res.writeHead(kod, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };

  return http.createServer(async (req, res) => {
    if (req.method !== 'GET') return json(res, 405, { hata: 'Yalnızca GET (salt okunur)' });
    const u = new URL(req.url, 'http://x');
    try {
      if (u.pathname === '/' || u.pathname === '/index.html') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(fs.readFileSync(path.join(KLASOR, 'index.html')));
      }
      const STATIK = { '/ev3d-cift.js': 'ev3d-cift.js', '/ev3d-cekirdek.js': 'ev3d-cekirdek.js' };
      if (STATIK[u.pathname]) { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }); return res.end(fs.readFileSync(path.join(KLASOR, STATIK[u.pathname]))); }
      if (u.pathname === '/api/plan') { res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); return res.end(fs.readFileSync(path.join(KLASOR, 'plan.json'))); }
      if (u.pathname === '/api/saglik') return json(res, 200, { ok: true, salt_okunur: true });
      if (u.pathname === '/api/ozet') {
        const o = await oku();
        if (!o.cihazlar) return json(res, 200, { baglanti: 'kopuk', hata: o.hata });
        return json(res, 200, { baglanti: 'bagli', ...ozetle(o.cihazlar, { bayat: o.bayat, sonOkuma: o.zaman ? new Date(o.zaman).toISOString() : null, hata: o.hata }) });
      }
      if (u.pathname === '/api/soru') {
        const o = await oku();
        if (!o.cihazlar) return json(res, 200, { cevap: `iHost'a şu an ulaşamıyorum: ${o.hata}`, niyet: null, kaynak: 'hata' });
        const k = cevapla(u.searchParams.get('q') || '', o.cihazlar, o.termostat);
        return json(res, 200, { cevap: k.cevap + (o.bayat ? ' (Dikkat: iHost\'a ulaşamadım, son bilinen veri.)' : ''), niyet: k.niyet, kaynak: 'kural' });
      }
      json(res, 404, { hata: 'Bulunamadı' });
    } catch (e) { json(res, 500, { hata: e.message }); }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = yukle();
  const port = Number(process.env.SONER_UI_PORT) || 8788;
  let sahte = null;
  if (process.env.SONER_UI_DEMO === '1') { sahte = (await import('../soner-ai/test/sahte-veri.mjs')).LISTE; const { cevir } = await import('../soner-smart-home-web/ihost-baglanti.js'); sahte = cevir(sahte); }
  sunucuOlustur({ config, sahteCihazlar: sahte }).listen(port, '127.0.0.1', () => console.log(`SONER SMART HOME arayüzü: http://127.0.0.1:${port} ${sahte ? '(DEMO verisi)' : '(canlı salt okunur)'}`));
}
