// Yönetim ekranını SAHTE verilerle yerelde açar ve ekran görüntüsü alır (iHost'a/Node-RED'e/internete bağlanmaz).
import { createRequire } from 'module';
import http from 'http';
import { readFileSync } from 'fs';
import { item, senaryo, tablo } from './sahte-veri.mjs';
const require = createRequire(import.meta.url);
const C = require('../cekirdek.js');
const { chromium } = require('playwright');
const TR = (g, s, d = 0) => Date.parse(`${g}T${String(s).padStart(2, '0')}:${String(d).padStart(2, '0')}:00+03:00`);
const t0 = TR('2026-12-12', 22, 30), mac = senaryo(t0);
const S = { durum: C.bosDurum(), ayar: C.varsayilanAyar(), kimlik: { apiKey: 'SAHTE', telegramToken: 'SAHTE', chatId: '1' } };
let now = 0;
const io = {
  async api(yol, q) {
    const b = { 'x-ratelimit-requests-remaining': '100' };
    if (yol === 'fixtures' && q.id) return { kod: 200, basliklar: b, govde: { errors: [], response: [mac(now)] } };
    if (yol === 'fixtures' && q.next) return { kod: 200, basliklar: b, govde: { errors: [], response: [mac(now)].filter((m) => m.fixture.status.short === 'NS').concat([1, 2, 3].map((i) => item({ id: 9100 + i, tarih: t0 + i * 7 * 864e5, fbEv: i % 2 === 1, rakip: [{ id: 549, name: 'Besiktas' }, { id: 998, name: 'Trabzonspor' }, { id: 3563, name: 'Istanbul Basaksehir' }][i - 1], lig: i === 2 ? { id: 3, name: 'UEFA Europa League', season: 2026, round: 'League Stage - 6' } : undefined }))) } };
    if (yol === 'fixtures' && q.last) return { kod: 200, basliklar: b, govde: { errors: [], response: [[2, 1, 'Kasimpasa'], [0, 0, 'Konyaspor'], [3, 1, 'Eyupspor'], [1, 2, 'Samsunspor'], [2, 0, 'Antalyaspor']].map(([f, r, ad], i) => item({ id: 8000 + i, tarih: t0 - (i + 1) * 7 * 864e5, kod: 'FT', dk: 90, golFb: f, golRk: r, rakip: { id: 700 + i, name: ad }, fbEv: i % 2 === 0 })) } };
    if (yol === 'standings') return { kod: 200, basliklar: b, govde: { errors: [], response: tablo() } };
    return { kod: 404, govde: null };
  },
  async anons() { return { ok: true }; }, async telegram() { return { ok: true }; }, async bekle() {}, kaydet() {},
};
for (now = t0 - 3 * 3600e3; now <= t0 + 80 * 60e3; now += 20000) await C.adim(S, now, io);
now = t0 + 80 * 60e3;
const html = readFileSync(new URL('../sayfa.html', import.meta.url), 'utf8');
const srv = http.createServer((req, res) => {
  if (req.url.startsWith('/fenerbahce/api/durum')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(C.ozet(S, now))); }
  if (req.method === 'POST') { let b = ''; req.on('data', (d) => b += d); req.on('end', () => { res.setHeader('content-type', 'application/json'); if (req.url.endsWith('/ayar')) { S.ayar = C.ayarBirlestir(JSON.parse(b)); return res.end(JSON.stringify({ ok: true, ayar: S.ayar })); } res.end('{"ok":true}'); }); return; }
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(html);
}).listen(0);
const port = srv.address().port;
const b = await chromium.launch(); const hatalar = [];
const sayfa = async (ad, w, h) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  p.on('console', (m) => m.type() === 'error' && hatalar.push(m.text())); p.on('pageerror', (e) => hatalar.push(e.message));
  await p.goto(`http://localhost:${port}/fenerbahce`); await p.waitForSelector('.rk'); await p.waitForTimeout(400);
  await p.screenshot({ path: new URL(`./${ad}.png`, import.meta.url).pathname, fullPage: true });
  return p;
};
const p1 = await sayfa('ekran-masaustu', 1280, 900);
// anahtar tıklama denemesi: telefon bildirimi kapat → ayar kaydedilir
const once = S.ayar.telefon; await p1.click('button.t[data-g="telefon"]'); await p1.waitForTimeout(300);
console.log('anahtar tıklama: telefon', once, '→', S.ayar.telefon);
await p1.click('button.t[data-t="sari"][data-k="ses"]'); await p1.waitForTimeout(300); console.log('tür anahtarı: sarı kart sesi →', S.ayar.turler.sari.ses);
await sayfa('ekran-telefon', 390, 844);
console.log('konsol hataları:', hatalar.length ? hatalar : 'yok');
await b.close(); srv.close();
