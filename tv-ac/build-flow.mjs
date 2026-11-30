// Node-RED sekmesi "TV Aç": Oturma Odası TV'sini (TCL Google TV) iHost Cast kartından açar/kapatır.
// Yöntem: Google TV kumanda protokolü (TLS 6466, eşleşme bir kez: node esles.mjs <ip>, sertifika gizli\).
//   GET  /tvac/kart         2×2 Cast kartı (açık/kapalı gösterir, dokununca değiştirir)
//   GET  /tvac/api/durum    { bagli, acik, ip }
//   POST /tvac/api/ac       { islem: 'ac' | 'kapat' | 'degistir' | 'ses+' | 'ses-' | 'sessiz' | 'tus' (+ tus: yukari|asagi|sol|sag|tamam|geri|ana|menu|oynat) }  (güç tuşu 26, duruma göre; bağlantı yoksa Wake-on-LAN)
//   GET  /tvac/kumanda      tam kumanda (Cast 4×4 kartı + telefon ana ekran kısayolu), /tvac/ikon.png
//   GET  /tvac/api/gunluk   son işlemler
// Kullanım: node build-flow.mjs [yukle]  → flow.json (sertifikasız); "yukle" ile Node-RED'e sertifikalı gönderilir.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const here = new URL('./', import.meta.url);
const NR = 'http://192.168.1.112:1880';
const tabDosya = new URL('tab-id.txt', here);
const TAB = existsSync(tabDosya) ? readFileSync(tabDosya, 'utf8').trim() : null;
const LIBS = [{ var: 'tls', module: 'tls' }, { var: 'http', module: 'http' }, { var: 'dgram', module: 'dgram' }, { var: 'fs', module: 'fs' }, { var: 'crypto', module: 'crypto' }];
const YUKLE = process.argv[2] === 'yukle';
const gz = (f) => YUKLE ? readFileSync(new URL('gizli/' + f, here), 'utf8') : '(gizli)';

let n = 0;
const id = () => 'tvac' + String(++n).padStart(12, '0');
const nodes = [];
const add = (o) => { o.id = id(); if (TAB) o.z = TAB; nodes.push(o); return o.id; };

// Kalıcı kumanda bağlantıları (tüm TV'ler) ve istek kodu ayrı dosyalarda: kurulum.js, isleyici.js
const KURULUM = readFileSync(new URL('kurulum.js', here), 'utf8').replace('__KEY__', () => JSON.stringify(gz('istemci.key'))).replace('__CERT__', () => JSON.stringify(gz('istemci.crt')));
const ISLEYICI = readFileSync(new URL('isleyici.js', here), 'utf8');

// 1) Kumanda düğümü: POST /tvac/api/ac ve GET /tvac/api/durum aynı düğümden geçer
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'cache-control': 'no-store' }, x: 660, y: 80, wires: [] });
  const fn = add({ type: 'function', name: 'Google TV kumanda', libs: LIBS, outputs: 1, timeout: 0, x: 410, y: 80, wires: [[res]],
    initialize: KURULUM, finalize: "const T = flow.get('TVler') || {}; for (const k in T) if (T[k] && T[k].kapat) T[k].kapat(); flow.set('TVler', null); flow.set('M', null);",
    func: ISLEYICI });
  add({ type: 'http in', name: 'POST /tvac/api/ac', url: '/tvac/api/ac', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 60, wires: [[fn]] });
  add({ type: 'http in', name: 'GET /tvac/api/durum', url: '/tvac/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 100, wires: [[fn]] });
}
// 2) Kart sayfası
{
  const html = readFileSync(new URL('kart.html', here), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 660, y: 160, wires: [] });
  const fn = add({ type: 'function', name: 'kart', outputs: 1, x: 410, y: 160, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /tvac/kart', url: '/tvac/kart', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 160, wires: [[fn]] });
}
// 2b) Kumanda sayfası (Cast kartı 4×4 + telefon) ve telefon simgesi
{
  const html = readFileSync(new URL('kumanda.html', here), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 660, y: 280, wires: [] });
  const fn = add({ type: 'function', name: 'kumanda', outputs: 1, x: 410, y: 280, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /tvac/kumanda', url: '/tvac/kumanda', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 280, wires: [[fn]] });
  const png = readFileSync(new URL('ikon.png', here)).toString('base64');
  const res2 = add({ type: 'http response', name: 'png', statusCode: '200', headers: { 'content-type': 'image/png', 'cache-control': 'max-age=86400' }, x: 660, y: 320, wires: [] });
  const fn2 = add({ type: 'function', name: 'simge', outputs: 1, x: 410, y: 320, wires: [[res2]], func: 'msg.payload = Buffer.from(' + JSON.stringify(png) + ", 'base64');\nreturn msg;" });
  add({ type: 'http in', name: 'GET /tvac/ikon.png', url: '/tvac/ikon.png', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 320, wires: [[fn2]] });
}
// 3) Günlük
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: {}, x: 660, y: 220, wires: [] });
  const fn = add({ type: 'function', name: 'günlük', outputs: 1, x: 410, y: 220, wires: [[res]], func: "const M = flow.get('M'); msg.payload = { bagli: !!(M && M.bagli), acik: M ? M.acik : null, ip: M ? M.ip : null, gunluk: flow.get('gunluk') || [] }; return msg;" });
  add({ type: 'http in', name: 'GET /tvac/api/gunluk', url: '/tvac/api/gunluk', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 220, wires: [[fn]] });
}
// iHost UI kartı "OTURMA ODASI TV" zaten oluşturuldu: cc2305d7-fa30-49c0-bc8f-6878ea83e979 (src /tvac/kart).

const flow = { label: 'TV Aç', info: 'Oturma Odası TV (TCL) aç/kapa kartı: Google TV kumanda protokolü (6466) + Wake-on-LAN. Kaynak: tv-ac\\\\', nodes };
if (TAB) flow.id = TAB;
if (!YUKLE) { writeFileSync(new URL('flow.json', here), JSON.stringify(flow, null, 1)); console.log('flow.json (sertifikasız):', nodes.length, 'düğüm'); }

if (YUKLE) {
  const tok = readFileSync(new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', import.meta.url), 'utf8').trim();
  const r = await fetch(NR + (TAB ? '/flow/' + TAB : '/flow'), {
    method: TAB ? 'PUT' : 'POST',
    headers: { 'content-type': 'application/json', 'x-otomasyon-token': tok, 'Node-RED-Deployment-Type': 'flows' },
    body: JSON.stringify(flow) });
  const g = await r.text();
  console.log('Node-RED:', r.status, g.slice(0, 200));
  if (r.ok && !TAB) { const yeni = JSON.parse(g).id; writeFileSync(tabDosya, yeni); console.log('sekme id:', yeni); }
}
