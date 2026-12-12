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
    if (!once || once.on !== on) k.son[sn] = Object.assign({}, once ? { uy: once.uy, ign: once.ign, pilUy: once.pilUy, sonUyari: once.sonUyari } : {}, { on, t: simdi, ad, rssi });
    else { if (rssi != null) k.son[sn].rssi = rssi; k.son[sn].ad = ad; }
  }
}
// ---- UYARILAR (hoparlör anonsu + Cast Sahne Günlüğü; telefona/dışarıya bir şey gitmez) ----
// Kural: pilli sensör (state.battery veya PENCERE/HAREKET) 90 dk, diğer cihazlar 10 dk sürekli çevrimdışı kalırsa (tekrar aralığı 6 sa / 2 sa), pili ≤%20 olursa, internet 3 dk kesilirse uyarı. Düzelince günlüğe "düzeldi" yazılır (anons yok).
// İlk görüldüğünde zaten çevrimdışı olan cihaz (ör. SONOFF KAMERASI) "beklenen" sayılır, çevrimiçi olana kadar uyarılmaz.
// Node-RED açıldıktan sonraki ilk 5 dk uyarı yok (iHost açılışında cihazlar kısa süre kopuk görünür).
// Anons: yalnız 08:00–23:00 (İstanbul), en çok 30 dk'da bir; gece olanlar sabah tek anonsta söylenir.
{
  const UYARI = '/data/tema/uyari.json';
  if (!context.get('ilk')) context.set('ilk', simdi);
  const hazir = simdi - context.get('ilk') >= 5 * 60000;
  const temiz = (s) => String(s || '').replace(/^[^\p{L}\p{N}]+/u, '').trim();
  const bu = k.uyari || (k.uyari = { bekle: [], sonAnons: 0 });
  const yeni = [], logla = [];
  const uy = (ad, tur, konus) => { logla.push({ zaman: simdi, ad: temiz(ad).toLocaleUpperCase('tr-TR') + ' ' + tur, duzeldi: false }); if (konus) yeni.push(konus); };
  const duz = (ad, tur) => logla.push({ zaman: simdi, ad: temiz(ad).toLocaleUpperCase('tr-TR') + ' ' + tur, duzeldi: true });
  if (Array.isArray(liste)) for (const d of liste) {
    const s = k.son[d.serial_number]; if (!s || d.display_category === 'bridge') continue;
    const ad = temiz(d.name || d.serial_number), kisa = ad.toLocaleLowerCase('tr-TR');
    if (s.on && s.ign) s.ign = false;
    if (!s.on && s.ign === undefined && !hazir) s.ign = true; // açılışta zaten çevrimdışı olan = beklenen (çevrimiçi olunca uyarı yeniden devreye girer)
    const pilli = Boolean((d.state && d.state.battery != null) || /pencere|hareket/i.test(ad));
    const esik = (pilli ? 90 : 10) * 60000;
    const tekrar = (pilli ? 6 : 2) * 3600000;
    if (!s.on && !s.ign && !s.uy && hazir && simdi - s.t >= esik && (!s.sonUyari || simdi - s.sonUyari >= tekrar)) { s.uy = true; s.sonUyari = simdi; uy(ad, 'koptu', kisa + ' pasif oldu'); }
    if (s.on && s.uy) { s.uy = false; duz(ad, 'geri geldi'); }
    const pil = d.state && d.state.battery ? d.state.battery.battery : null;
    if (pil != null && s.on) {
      if (pil <= 20 && !s.pilUy) { s.pilUy = true; uy(ad, 'pil %' + pil, kisa + ' pili yüzde ' + pil + ' kaldı'); }
      else if (pil > 30 && s.pilUy) s.pilUy = false;
    }
  }
  if (!net) { if (!bu.netT) bu.netT = simdi; if (!bu.netUy && hazir && simdi - bu.netT >= 3 * 60000) { bu.netUy = true; uy('İNTERNET', 'kesildi'); } }
  else { if (bu.netUy) duz('İNTERNET', 'geri geldi · ' + Math.round((simdi - bu.netT) / 60000) + ' dk'); bu.netT = 0; bu.netUy = false; }
  // günlük (Cast Sahne Günlüğü okur: /data/tema/uyari.json, son 30)
  if (logla.length) { let g = { olaylar: [] }; try { g = JSON.parse(fs.readFileSync(UYARI, 'utf8')); } catch (e) {} g.olaylar = logla.reverse().concat(g.olaylar || []).slice(0, 30); try { fs.mkdirSync('/data/tema', { recursive: true }); fs.writeFileSync(UYARI, JSON.stringify(g)); } catch (e) { node.warn(e.message); } }
  // anons
  const saat = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
  bu.bekle = (bu.bekle || []).concat(yeni).slice(-6);
  if (bu.bekle.length && saat >= 8 && saat < 23 && simdi - (bu.sonAnons || 0) >= 30 * 60000) {
    const metin = 'Dikkat. ' + bu.bekle.slice(0, 3).join('. ') + (bu.bekle.length > 3 ? '. Ve ' + (bu.bekle.length - 3) + ' uyarı daha.' : '.');
    bu.bekle = []; bu.sonAnons = simdi;
    try { const g = JSON.stringify({ metin: metin.slice(0, 180), hedef: 'hepsi' });
      await new Promise((ok) => { const q = http.request({ hostname: '127.0.0.1', port: 1880, path: '/anons/api/gonder', method: 'POST', timeout: 20000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(g) } }, (r) => { r.resume(); r.on('end', ok); }); q.on('error', ok); q.on('timeout', () => { q.destroy(); ok(); }); q.end(g); }); } catch (e) {}
  }
}
k.sonKontrol = simdi;
context.set('k', k);
yaz(k);
node.status({ fill: net ? 'green' : 'red', shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + ' · ' + k.olaylar.length + ' olay' });
return null;` });
  add({ type: 'inject', name: 'dakikada bir', props: [], repeat: '60', crontab: '', once: true, onceDelay: '20', topic: '', x: 150, y: 80, wires: [[fn]] });
}
// 1b) Pencere açıldı anonsu: 3 sn'de bir, anında. Saat 18:09–08:00 (İstanbul). Kapalı→açık geçişinde adını söyler (2026-12-12)
{
  const fn = add({ type: 'function', name: 'pencere anonsu', libs: LIBS, outputs: 0, timeout: 0, x: 380, y: 120, func: String.raw`
const simdi = Date.now();
if (simdi - (context.get('mesgul') || 0) < 20000) return null;
context.set('mesgul', simdi);
try {
  const liste = await new Promise((ok, red) => {
    const r = http.get({ hostname: '127.0.0.1', port: 1880, path: '/panel/api/devices', timeout: 8000 }, (res) => { let b = ''; res.on('data', (d) => b += d); res.on('end', () => { try { const j = JSON.parse(b); ok((j.data && j.data.device_list) || j.device_list || j); } catch (e) { red(e); } }); });
    r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); r.on('error', red);
  });
  if (!Array.isArray(liste)) return null;
  const t = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':');
  const dk = Number(t[0]) * 60 + Number(t[1]);
  const gece = dk >= 18 * 60 || dk < 8 * 60;
  const pen = context.get('pen') || {}, penA = context.get('penA') || {}, acilan = [];
  for (const d of liste) {
    if (d.display_category !== 'contactSensor' || !/pencere/i.test(d.name || '') || d.online === false) continue;
    const c = d.state && d.state.contact ? d.state.contact.contact : undefined; if (typeof c !== 'boolean') continue;
    const sn = d.serial_number, onceki = pen[sn]; pen[sn] = c;
    if (c === true && onceki === false && gece && simdi - (penA[sn] || 0) >= 60000) {
      penA[sn] = simdi;
      const ad = String(d.name).replace(/^[^\p{L}\p{N}]+/u, '').trim().toLocaleUpperCase('tr-TR');
      acilan.push(ad.replace(/^M\. /, 'mutfak ').replace(/^O\. /, 'birinci oturma ').replace(/^OTURMA O\. /, 'ikinci oturma ').replace(/^YEMEK O\. /, 'yemek odası ').toLocaleLowerCase('tr-TR'));
    }
  }
  context.set('pen', pen); context.set('penA', penA);
  if (acilan.length) {
    const g = JSON.stringify({ metin: acilan.map((x) => x + ' açıldı.').join(' '), hedef: 'hepsi' });
    await new Promise((ok) => { const q = http.request({ hostname: '127.0.0.1', port: 1880, path: '/anons/api/gonder', method: 'POST', timeout: 20000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(g) } }, (r) => { r.resume(); r.on('end', ok); }); q.on('error', ok); q.on('timeout', () => { q.destroy(); ok(); }); q.end(g); });
  }
  node.status({ fill: 'green', shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + (gece ? ' · dinliyor' : ' · gündüz') });
} catch (e) { node.status({ fill: 'red', shape: 'dot', text: String(e.message).slice(0, 40) }); }
context.set('mesgul', 0);
return null;` });
  add({ type: 'inject', name: '3 sn', props: [], repeat: '3', crontab: '', once: true, onceDelay: '25', topic: '', x: 150, y: 120, wires: [[fn]] });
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
