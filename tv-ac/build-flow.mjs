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
const LIBS = [{ var: 'tls', module: 'tls' }, { var: 'http', module: 'http' }, { var: 'dgram', module: 'dgram' }, { var: 'fs', module: 'fs' }];
const YUKLE = process.argv[2] === 'yukle';
const gz = (f) => YUKLE ? readFileSync(new URL('gizli/' + f, here), 'utf8') : '(gizli)';

let n = 0;
const id = () => 'tvac' + String(++n).padStart(12, '0');
const nodes = [];
const add = (o) => { o.id = id(); if (TAB) o.z = TAB; nodes.push(o); return o.id; };

// Kalıcı kumanda bağlantısı: flow 'M' içinde (bellek bağlamı). TV durumu değişince TV kendisi bildirir.
const KURULUM = String.raw`
const KEY = ${JSON.stringify(gz('istemci.key'))};
const CERT = ${JSON.stringify(gz('istemci.crt'))};
const MAC = '04:f4:d8:19:45:d3';
const varint = (n) => { const b = []; while (n > 127) { b.push((n & 127) | 128); n >>>= 7; } b.push(n); return Buffer.from(b); };
const vi = (f, v) => Buffer.concat([varint(f << 3), varint(v)]);
const by = (f, b) => { b = Buffer.isBuffer(b) ? b : Buffer.from(b); return Buffer.concat([varint((f << 3) | 2), varint(b.length), b]); };
function coz(buf) { const o = {}; let i = 0; const rv = () => { let r = 0, s = 0, c; do { c = buf[i++]; r += (c & 127) * 2 ** s; s += 7; } while (c & 128); return r; };
  while (i < buf.length) { const k = rv(), f = k >> 3, t = k & 7; let v; if (t === 0) v = rv(); else if (t === 2) { const l = rv(); v = buf.slice(i, i + l); i += l; } else if (t === 5) { v = buf.readUInt32LE(i); i += 4; } else if (t === 1) { i += 8; v = 0; } else break; (o[f] = o[f] || []).push(v); } return o; }
function eureka(ip, ms) {
  return new Promise((ok) => {
    const r = http.get({ hostname: ip, port: 8008, path: '/setup/eureka_info?params=name', timeout: ms || 2500 }, (res) => {
      let b = ''; res.setEncoding('utf8'); res.on('data', (c) => b += c); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok(null); } });
    });
    r.on('timeout', () => r.destroy()); r.on('error', () => ok(null));
  });
}
const tvMi = (e) => !!(e && /oturma/i.test(e.name || '') && /\btv/i.test(e.name || ''));
function wol() {
  return new Promise((ok) => {
    const m = Buffer.from(MAC.replace(/:/g, ''), 'hex'); const p = Buffer.concat([Buffer.alloc(6, 0xff)].concat(Array(16).fill(m)));
    const s = dgram.createSocket('udp4'); s.on('error', () => { try { s.close(); } catch (e) {} ok(false); });
    s.bind(() => { s.setBroadcast(true); let k = 6; for (let i = 0; i < 3; i++) for (const a of ['192.168.1.255', '255.255.255.255']) s.send(p, 9, a, () => { if (--k === 0) { s.close(); ok(true); } }); });
  });
}
const M = { ip: '192.168.1.110', bagli: false, acik: null, sock: null, kapali: false, sonTarama: 0, zamanlayici: null, bekleyen: [] };
M.durumYaz = () => node.status({ fill: M.bagli ? (M.acik ? 'green' : 'grey') : 'red', shape: 'dot', text: (M.bagli ? (M.acik ? 'AÇIK' : 'KAPALI') : 'bağlı değil') + ' ' + M.ip });
M.yolla = (m) => { if (M.sock) M.sock.write(Buffer.concat([varint(m.length), m])); };
M.tus = (kod) => { M.yolla(by(10, Buffer.concat([vi(1, kod), vi(2, 3)]))); };
M.ipBul = async () => {
  if (tvMi(await eureka(M.ip))) return true;
  if (Date.now() - M.sonTarama < 60000) return false;
  M.sonTarama = Date.now(); const ipler = []; for (let i = 2; i < 255; i++) ipler.push('192.168.1.' + i);
  let bul = null; for (let p = 0; p < ipler.length && !bul; p += 40) await Promise.all(ipler.slice(p, p + 40).map(async (x) => { if (tvMi(await eureka(x, 1500))) bul = x; }));
  if (bul) { M.ip = bul; return true; } return false;
};
M.baglan = () => {
  if (M.kapali || M.sock) return;
  clearTimeout(M.zamanlayici);
  let rest = Buffer.alloc(0);
  const s = tls.connect({ host: M.ip, port: 6466, key: KEY, cert: CERT, rejectUnauthorized: false, timeout: 15000 });
  M.sock = s;
  s.on('data', (d) => {
    rest = Buffer.concat([rest, d]);
    while (rest.length) {
      let i = 0, l = 0, sh = 0, c; do { c = rest[i++]; l += (c & 127) << sh; sh += 7; } while (c & 128 && i < rest.length);
      if (rest.length < i + l) break;
      const m = coz(rest.slice(i, i + l)); rest = rest.slice(i + l);
      if (m[1]) M.yolla(by(1, Buffer.concat([vi(1, 622), by(2, Buffer.concat([by(1, 'iHost'), by(2, 'Sonoff'), vi(3, 1), by(4, '1'), by(5, 'atvremote'), by(6, '1.0.0')]))])));
      if (m[2]) { M.yolla(by(2, vi(1, 622))); M.bagli = true; }
      if (m[8]) M.yolla(by(9, vi(1, (coz(m[8][0])[1] || [0])[0])));
      if (m[40]) { M.acik = (coz(m[40][0])[1] || [0])[0] === 1; M.bagli = true; M.sonDegisim = Date.now(); const b = M.bekleyen; M.bekleyen = []; b.forEach((f) => f()); }
      // Ses seviyesi (RemoteSetVolumeLevel): 6 = en yüksek, 7 = seviye, 8 = sessiz
      if (m[50]) { const v = coz(m[50][0]); M.ses = { seviye: (v[7] || [0])[0], max: (v[6] || [100])[0], sessiz: !!(v[8] || [0])[0] }; }
      M.durumYaz();
    }
  });
  s.on('timeout', () => s.destroy());
  s.on('error', () => {});
  s.on('close', () => {
    if (M.sock === s) M.sock = null; M.bagli = false; M.durumYaz();
    if (M.kapali) return;
    M.zamanlayici = setTimeout(async () => { await M.ipBul(); M.baglan(); }, 10000);
  });
};
M.durumBekle = (ms) => new Promise((ok) => { const t = setTimeout(ok, ms); M.bekleyen.push(() => { clearTimeout(t); ok(); }); });
M.kapat = () => { M.kapali = true; clearTimeout(M.zamanlayici); if (M.sock) M.sock.destroy(); };
M.wol = wol;
const eski = flow.get('M'); if (eski && eski.kapat) eski.kapat();
flow.set('M', M);
M.ipBul().then(() => M.baglan());
`;

// 1) Kumanda düğümü: POST /tvac/api/ac ve GET /tvac/api/durum aynı düğümden geçer
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'cache-control': 'no-store' }, x: 660, y: 80, wires: [] });
  const fn = add({ type: 'function', name: 'Google TV kumanda', libs: LIBS, outputs: 1, timeout: 0, x: 410, y: 80, wires: [[res]],
    initialize: KURULUM, finalize: "const M = flow.get('M'); if (M && M.kapat) M.kapat(); flow.set('M', null);",
    func: String.raw`
const M = flow.get('M');
const ozet = () => ({ bagli: !!(M && M.bagli), acik: M ? M.acik : null, ip: M ? M.ip : null, ses: M ? M.ses || null : null });
if (!M) { msg.payload = { ok: false, hata: 'hazır değil' }; return msg; }
if (msg.req.method === 'GET') { msg.payload = ozet(); return msg; }
const b = msg.payload || {};
// Ses tuşları: yalnız TV açık ve bağlıyken (24 ses+, 25 ses−, 164 sessiz)
const SES = { 'ses+': 24, 'ses-': 25, sessiz: 164 };
if (SES[b.islem]) {
  msg.payload = M.bagli && M.acik ? Object.assign({ ok: true, islem: b.islem }, ozet()) : Object.assign({ ok: false, islem: b.islem, hata: M.bagli ? 'TV kapalı' : 'TV bağlantısı yok' }, ozet());
  if (msg.payload.ok) { M.tus(SES[b.islem]); await new Promise((ok) => setTimeout(ok, 350)); msg.payload.ses = M.ses || null; }
  return msg;
}
// Kumanda tuşları (Android tuş kodları): yön, Tamam, Geri, Ana ekran, Menü, oynat/duraklat — yalnız TV açık ve bağlıyken
const TUS = { yukari: 19, asagi: 20, sol: 21, sag: 22, tamam: 23, geri: 4, ana: 3, menu: 82, oynat: 85 };
if (b.islem === 'tus') {
  const k = TUS[b.tus];
  if (!k) { msg.statusCode = 400; msg.payload = Object.assign({ ok: false, hata: 'bilinmeyen tuş' }, ozet()); return msg; }
  msg.payload = M.bagli && M.acik ? Object.assign({ ok: true, islem: 'tus', tus: b.tus }, ozet()) : Object.assign({ ok: false, islem: 'tus', hata: M.bagli ? 'TV kapalı' : 'TV bağlantısı yok' }, ozet());
  if (msg.payload.ok) M.tus(k);
  return msg;
}
let islem = ['ac', 'kapat', 'degistir'].includes(b.islem) ? b.islem : 'ac';
const bas = Date.now(); let sonuc;
try {
  if (!M.bagli) {
    // TV derin uykuda olabilir (Wi-Fi kapalı): uyandırmayı dene, en çok ~7 sn bekle
    await M.wol();
    for (let k = 0; k < 7 && !M.bagli; k++) { if (!M.sock) M.baglan(); await new Promise((r) => setTimeout(r, 1000)); if (k === 3) await M.wol(); }
  }
  if (!M.bagli) { M.ipBul().then(() => M.baglan()); throw new Error('TV derin uykuda, kumandayla açın'); }
  if (islem === 'degistir') islem = M.acik ? 'kapat' : 'ac';
  if ((islem === 'ac') !== !!M.acik) {
    // Güç tuşu (26); ikinci kez basmak kapatabileceği için tekrar basılmaz
    M.tus(26); await M.durumBekle(3000);
    // Tutmadıysa yedek: "uyan" (224) — tek başına açmıyor ama derin beklemede güç tuşundan sonra işe yaradı; kapatma riski yok
    if (islem === 'ac' && !M.acik) { M.tus(224); await M.durumBekle(5000); }
  }
  sonuc = Object.assign({ ok: (islem === 'ac') === !!M.acik, islem, sure: Date.now() - bas }, ozet());
  if (!sonuc.ok) sonuc.hata = 'TV ' + (islem === 'ac' ? 'açılmadı' : 'kapanmadı');
} catch (e) { sonuc = Object.assign({ ok: false, islem, hata: String(e.message || e).slice(0, 80) }, ozet()); }
const g = flow.get('gunluk') || []; g.unshift(Object.assign({ zaman: new Date().toISOString(), kim: msg.req.ip }, sonuc)); flow.set('gunluk', g.slice(0, 15));
msg.payload = sonuc; return msg;` });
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
