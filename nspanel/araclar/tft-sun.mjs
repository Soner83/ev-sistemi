// Ekran dosyasını (.tft) ev ağında GEÇİCİ olarak sunar. iHost/Node-RED'e dokunmaz.
// Kullanım:  node araclar/tft-sun.mjs [dosya] [dakika]   (varsayılan: tjc/derleme/soner_nspanel.tft, 20 dk)
// - Yalnızca bu tek dosya (adı: /soner_nspanel.tft) ve yalnızca ev ağı/yerel adresler.
// - HTTP Range (kısmi indirme) desteklenir. Süre dolunca kendiliğinden kapanır.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const burada = path.dirname(fileURLToPath(import.meta.url));
const dosya = path.resolve(process.argv[2] || path.join(burada, '..', 'tjc', 'derleme', 'soner_nspanel.tft'));
const dakika = Number(process.argv[3] || 20);
const PORT = Number(process.env.PORT || 8099);
const AD = '/soner_nspanel.tft';
if (!fs.existsSync(dosya)) { console.error('Dosya yok:', dosya); process.exit(1); }
const veri = fs.readFileSync(dosya);
const ozet = crypto.createHash('sha256').update(veri).digest('hex');
const izinli = (ip) => /^(::ffff:)?(127\.0\.0\.1|192\.168\.1\.\d{1,3})$/.test(String(ip || '')) || ip === '::1';
const gunluk = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

const sunucu = http.createServer((q, s) => {
  const ip = q.socket.remoteAddress;
  if (!izinli(ip)) { gunluk('RED (ağ dışı)', ip); s.writeHead(403).end(); return; }
  const yol = (q.url || '').split('?')[0];
  if (q.method !== 'GET' && q.method !== 'HEAD') { s.writeHead(405).end(); return; }
  if (yol !== AD) { gunluk('RED (yol)', ip, yol); s.writeHead(404).end(); return; }
  let bas = 0, son = veri.length - 1, kod = 200;
  const r = /^bytes=(\d*)-(\d*)$/.exec(q.headers.range || '');
  if (r && (r[1] !== '' || r[2] !== '')) {
    if (r[1] === '') { bas = Math.max(0, veri.length - Number(r[2])); } else { bas = Number(r[1]); if (r[2] !== '') son = Math.min(son, Number(r[2])); }
    if (bas > son || bas >= veri.length) { s.writeHead(416, { 'Content-Range': `bytes */${veri.length}` }).end(); return; }
    kod = 206;
  }
  const parca = veri.subarray(bas, son + 1);
  const baslik = { 'Content-Type': 'application/octet-stream', 'Content-Length': parca.length, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  if (kod === 206) baslik['Content-Range'] = `bytes ${bas}-${son}/${veri.length}`;
  s.writeHead(kod, baslik);
  gunluk(kod, ip, q.method, q.headers.range || 'tam', parca.length + ' bayt');
  if (q.method === 'HEAD') s.end(); else s.end(parca);
});
sunucu.listen(PORT, '0.0.0.0', () => {
  const adresler = Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);
  console.log(`Sunuluyor: ${dosya}\nBoyut: ${veri.length} bayt  SHA-256: ${ozet}`);
  for (const a of adresler) console.log(`  http://${a}:${PORT}${AD}`);
  console.log(`${dakika} dk sonra kapanır. Durdurmak: Ctrl+C`);
});
setTimeout(() => { console.log('Süre doldu, kapatıldı.'); process.exit(0); }, dakika * 60000);
