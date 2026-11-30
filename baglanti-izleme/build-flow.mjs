// Bağlantı İzleme (Node-RED sekmesi): dakikada bir Ev Paneli cihaz listesini ve interneti kontrol eder,
// çevrimiçi/çevrimdışı değişimlerini ve internet kopmalarını /data/baglanti/kayit.json'a yazar (son 3000 olay).
//   GET /izleme/api/kayit[?saat=24]   olaylar (en yeni önce) + özet (cihaz başına kopma sayısı)
//   GET /izleme                      basit tablo sayfası
// Güncelleme: node build-flow.mjs yukle   (salt okur; hiçbir cihaza komut göndermez)
import { readFileSync, writeFileSync, existsSync } from 'fs';
const here = new URL('./', import.meta.url);
const tabDosya = new URL('tab-id.txt', here);
const TAB = existsSync(tabDosya) ? readFileSync(tabDosya, 'utf8').trim() : '';
const YUKLE = process.argv.includes('yukle');
const NR = 'http://192.168.1.112:1880';
const nodes = []; let sira = 0;
const id = () => 'bgiz' + String(++sira).padStart(12, '0');
const add = (n) => { n.id = n.id || id(); if (TAB) n.z = TAB; nodes.push(n); return n.id; };
const LIBS = [{ var: 'http', module: 'http' }, { var: 'dns', module: 'dns' }, { var: 'fs', module: 'fs' }];

const ORTAK = String.raw`
const DIR = '/data/baglanti', DOSYA = DIR + '/kayit.json';
function oku() { try { return JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch (e) { return { olaylar: [], son: {} }; } }
function yaz(k) { try { fs.mkdirSync(DIR, { recursive: true }); k.olaylar = k.olaylar.slice(-3000); fs.writeFileSync(DOSYA, JSON.stringify(k)); } catch (e) { node.warn('yazılamadı ' + e.message); } }
`;

// 1) Dakikada bir kontrol
{
  const fn = add({ type: 'function', name: 'kontrol', libs: LIBS, outputs: 0, timeout: 0, x: 380, y: 80, func: ORTAK + String.raw`
const simdi = Date.now();
const k = context.get('k') || oku();
const olay = (o) => { o.t = simdi; k.olaylar.push(o); };
// internet: Google adresinin çözümlenmesi
const net = await new Promise((ok) => { const z = setTimeout(() => ok(false), 6000); dns.resolve4('www.google.com', (e) => { clearTimeout(z); ok(!e); }); });
if (k.son.__internet === undefined) k.son.__internet = true;
if (net !== k.son.__internet) { olay({ ad: 'İNTERNET', durum: net ? 'geldi' : 'koptu' }); k.son.__internet = net; }
// cihazlar (Ev Paneli API'si, salt okuma)
let liste = null;
try {
  liste = await new Promise((ok, red) => {
    const r = http.get({ hostname: '127.0.0.1', port: 1880, path: '/panel/api/devices', timeout: 15000 }, (res) => { let b = ''; res.on('data', (d) => b += d); res.on('end', () => { try { const j = JSON.parse(b); ok((j.data && j.data.device_list) || j.device_list || j); } catch (e) { red(e); } }); });
    r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); r.on('error', red);
  });
} catch (e) { if (k.son.__ihost !== false) olay({ ad: 'İHOST', durum: 'koptu', hata: String(e.message).slice(0, 60) }); k.son.__ihost = false; }
if (Array.isArray(liste)) {
  if (k.son.__ihost === false) olay({ ad: 'İHOST', durum: 'geldi' });
  k.son.__ihost = true;
  for (const d of liste) {
    const sn = d.serial_number, on = d.online !== false, ad = String(d.name || sn).trim();
    const rssi = d.state && d.state.rssi ? d.state.rssi.rssi : null;
    const once = k.son[sn];
    if (once && once.on !== on) olay({ ad, sn, durum: on ? 'geldi' : 'koptu', rssi: rssi != null ? rssi : once.rssi, sure: on && once.t ? Math.round((simdi - once.t) / 1000) : undefined });
    if (!once || once.on !== on) k.son[sn] = { on, t: simdi, ad, rssi };
    else { if (rssi != null) k.son[sn].rssi = rssi; k.son[sn].ad = ad; }
  }
}
k.sonKontrol = simdi;
context.set('k', k);
yaz(k);
node.status({ fill: net ? 'green' : 'red', shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + ' · ' + k.olaylar.length + ' olay' });
return null;` });
  add({ type: 'inject', name: 'dakikada bir', props: [], repeat: '60', crontab: '', once: true, onceDelay: '20', topic: '', x: 150, y: 80, wires: [[fn]] });
}
// 2) Kayıt API'si
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'cache-control': 'no-store' }, x: 640, y: 160, wires: [] });
  const fn = add({ type: 'function', name: 'kayıt', libs: LIBS, outputs: 1, x: 380, y: 160, wires: [[res]], func: ORTAK + String.raw`
const k = oku();
const saat = Math.min(24 * 30, Math.max(1, Number(msg.req.query.saat) || 24));
const sinir = Date.now() - saat * 3600000;
const l = k.olaylar.filter((o) => o.t >= sinir).reverse();
const ozet = {};
for (const o of l) if (o.durum === 'koptu') ozet[o.ad] = (ozet[o.ad] || 0) + 1;
const cevrimdisi = Object.values(k.son).filter((x) => x && typeof x === 'object' && x.on === false).map((x) => ({ ad: x.ad, beri: x.t, rssi: x.rssi }));
msg.payload = { saat, sonKontrol: k.sonKontrol || null, kopmaSayisi: ozet, suAnCevrimdisi: cevrimdisi, olaylar: l };
return msg;` });
  add({ type: 'http in', name: 'GET /izleme/api/kayit', url: '/izleme/api/kayit', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 160, wires: [[fn]] });
}
// 3) Basit sayfa
{
  const html = readFileSync(new URL('sayfa.html', here), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 640, y: 220, wires: [] });
  const fn = add({ type: 'function', name: 'sayfa', outputs: 1, x: 380, y: 220, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /izleme', url: '/izleme', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 220, wires: [[fn]] });
}
const flow = { label: 'Bağlantı İzleme', info: 'Cihaz çevrimiçi/çevrimdışı ve internet kopmaları kaydı (salt okur). Kaynak: baglanti-izleme', nodes };
if (TAB) flow.id = TAB;
writeFileSync(new URL('flow.json', here), JSON.stringify(flow, null, 1));
console.log('flow.json:', nodes.length, 'düğüm');
if (YUKLE) {
  const tok = readFileSync(new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', import.meta.url), 'utf8').trim();
  const r = await fetch(NR + (TAB ? '/flow/' + TAB : '/flow'), { method: TAB ? 'PUT' : 'POST', headers: { 'content-type': 'application/json', 'x-otomasyon-token': tok, 'Node-RED-Deployment-Type': 'flows' }, body: JSON.stringify(flow) });
  const g = await r.text(); console.log('Node-RED:', r.status, g.slice(0, 200));
  if (r.ok && !TAB) { writeFileSync(tabDosya, JSON.parse(g).id); console.log('sekme id:', JSON.parse(g).id); }
}
