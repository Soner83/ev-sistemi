// Misafir Wi-Fi — Cast/telefon kartı: Wi-Fi QR kodu + ağ adı + (dokununca) şifre. Yeni cihaz/kural eklemez, mevcut hiçbir şeye dokunmaz.
//   GET  /misafir              kart sayfası (sayfa.html; iframe'de ya da ?kart=1 ise sade kart)
//   GET  /misafir/qr.js        QR kütüphanesi (qrcode-generator 2.0.4, MIT; qrcode.js)
//   GET  /misafir/ayar         ayar formu (ayar.html) — ağ adı + şifreyi KULLANICI yazar
//   GET  /misafir/api/wifi     {ssid, sifre, guvenlik, gizli}  (kart okur)
//   GET/POST /misafir/api/ayar ayar oku (şifre dönmez) / kaydet (yalnız ev ağından)
//   POST /misafir/api/yenile   şifreyi şimdi yenile (modem + kart; yalnız ev ağından) · her gece 04:10'da otomatik de yenilenir
//   GET  /misafir/api/durum    son yenileme / hazır mı (şifre dönmez)
//   POST /misafir/api/modem-ayar {oid, adAlani, sifreAlani}  modemde misafir ağının alanları (bir kez; yalnız ev ağından)
// Şifre yalnız iHost'ta /data/misafir/wifi.json içinde durur; GİT'E GİRMEZ, bu dosyada yoktur.
// Kullanım: node build-flow.mjs [yukle]  · ilk kez POST /flow (sekme id → tab-id.txt), sonra PUT /flow/<id>
// Geri alma: DELETE /flow/<id> (+ iHost'ta MİSAFİR WI-FI UI kartını sil)
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const IDP = new URL('./tab-id.txt', here);
let TAB = fs.existsSync(IDP) ? fs.readFileSync(IDP, 'utf8').trim() : 'misafirwifi0tab01';
const nodes = [];
const n = (id, o) => { const x = Object.assign({ id: 'mw' + id, z: TAB }, o); nodes.push(x); return x; };
const modemKodu = (() => { const k = fs.readFileSync(new URL('../tablet-internet/build-flow.mjs', here), 'utf8'); return k.slice(k.indexOf('function istek('), k.indexOf('// Tek seferde')); })();   // TP-Link EX520v istemcisi (Tablet İnternet ile aynı)
const yenileKodu = fs.readFileSync(new URL('./yenile.js', here), 'utf8');
const rd = (f) => fs.readFileSync(new URL('./' + f, here), 'utf8');

const wifiFn = String.raw`
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
try { const w = JSON.parse(fs.readFileSync('/data/misafir/wifi.json', 'utf8'));
  msg.payload = { ssid: w.ssid, sifre: w.guvenlik === 'nopass' ? '' : w.sifre, guvenlik: w.guvenlik, gizli: !!w.gizli };
} catch (e) { msg.payload = {}; }
return msg;`;

const ayarOkuFn = String.raw`
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
try { const w = JSON.parse(fs.readFileSync('/data/misafir/wifi.json', 'utf8'));
  msg.payload = { ssid: w.ssid, guvenlik: w.guvenlik, gizli: !!w.gizli, sifreVar: !!w.sifre };   // şifre ASLA geri dönmez
} catch (e) { msg.payload = {}; }
return msg;`;

const ayarYazFn = String.raw`
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
const ev = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:|f[cd][0-9a-f]{2}:)/i.test(ip);
if (!ev) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return msg; }
const g = msg.payload || {};
const ssid = typeof g.ssid === 'string' ? g.ssid.trim() : '';
const guv = g.guvenlik === 'nopass' ? 'nopass' : 'WPA';
let eski = {}; try { eski = JSON.parse(fs.readFileSync('/data/misafir/wifi.json', 'utf8')); } catch (e) {}
let sifre = typeof g.sifre === 'string' ? g.sifre : '';
if (guv === 'WPA' && !sifre && eski.guvenlik === 'WPA' && eski.ssid === ssid) sifre = eski.sifre || '';   // boş bırakılırsa eskisi kalır
const bad = (h) => { msg.statusCode = 400; msg.payload = { ok: false, hata: h }; return msg; };
if (!ssid || ssid.length > 32) return bad('ağ adı 1–32 karakter olmalı');
if (guv === 'WPA' && !(sifre.length >= 8 && sifre.length <= 63) && !/^[0-9a-fA-F]{64}$/.test(sifre)) return bad('şifre 8–63 karakter olmalı');
if (/[\r\n]/.test(ssid + sifre)) return bad('satır sonu olamaz');
fs.mkdirSync('/data/misafir', { recursive: true });
fs.writeFileSync('/data/misafir/wifi.json', JSON.stringify({ ssid, guvenlik: guv, sifre: guv === 'nopass' ? '' : sifre, gizli: !!g.gizli, zaman: Date.now() }), { mode: 0o600 });
node.status({ fill: 'green', shape: 'dot', text: 'ayar kaydedildi' });
msg.statusCode = 200; msg.payload = { ok: true };
return msg;`;


const modemAyarFn = String.raw`
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
const ev = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:|f[cd][0-9a-f]{2}:)/i.test(ip);
if (!ev) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return msg; }
const g = msg.payload || {}, ok = (x) => typeof x === 'string' && /^[A-Za-z0-9_]{1,64}$/.test(x);
if (!ok(g.oid) || !ok(g.adAlani) || !ok(g.sifreAlani)) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'oid, adAlani, sifreAlani gerekli (harf/rakam/_)' }; return msg; }
fs.mkdirSync('/data/misafir', { recursive: true });
fs.writeFileSync('/data/misafir/modem.json', JSON.stringify({ oid: g.oid, adAlani: g.adAlani, sifreAlani: g.sifreAlani }), { mode: 0o600 });
msg.statusCode = 200; msg.payload = { ok: true };
return msg;`;

const durumFn = String.raw`
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const oku = (f, y) => { try { return JSON.parse(fs.readFileSync('/data/misafir/' + f, 'utf8')); } catch (e) { return y; } };
const w = oku('wifi.json', {}), son = oku('yenileme.json', null);
msg.payload = { hazir: !!oku('modem.json', null), yenileme: w.yenileme || null, son: son && { zaman: son.zaman, ok: son.ok, hata: son.hata, kaynak: son.kaynak } };
return msg;`;

const onFn = String.raw`
const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
const ev = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:|f[cd][0-9a-f]{2}:)/i.test(ip);
if (!ev) { msg.headers = { 'content-type': 'application/json' }; msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return [null, msg]; }
msg.kaynak = 'elle';
return [msg, null];`;

const yenileFn = String.raw`
const PROFIL = '';
@@MODEM@@
@@KY@@
const DIR = '/data/misafir';
const oku = (a, v) => { try { return JSON.parse(fs.readFileSync(DIR + '/' + a, 'utf8')); } catch (e) { return v; } };
const yaz = (a, o) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(DIR + '/' + a, JSON.stringify(o), { mode: 0o600 });
  if (a.startsWith('yedek-modem-')) { const f = fs.readdirSync(DIR).filter(x => x.startsWith('yedek-modem-')).sort(); f.slice(0, -5).forEach(x => { try { fs.unlinkSync(DIR + '/' + x); } catch (e) {} }); } };
const bitir = (m, o) => { if (m.req) { m.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' }; m.statusCode = o.ok ? 200 : 500; m.payload = o; return m; } return null; };
const saat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date());
const gun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
const simdi = Date.now();
let kayit = oku('yenileme.json', { gun, hata: 0 });
if (kayit.gun !== gun) kayit = { gun, hata: 0, otoGun: kayit.otoGun };
if (msg.kaynak === 'otomatik') {                                   // her gece 04:10–05:00 arası günde bir kez; en çok 3 başarısız deneme
  if (saat < '04:10' || saat > '05:00' || kayit.otoGun === gun || kayit.hata >= 3) return null;
  if (!oku('modem.json', null) || !oku('wifi.json', null)) return null;
  if (kayit.zaman && simdi - kayit.zaman < 10 * 60000) return null;
}
if (context.get('kilit') && simdi - context.get('kilit') < 5 * 60000) return bitir(msg, { ok: false, hata: 'başka bir yenileme sürüyor' });
context.set('kilit', simdi);
try {
  const modemIle = async (fn) => {
    const k = oku('../tablet-internet/kimlik.json', null);
    if (!k) throw Object.assign(new Error('Modem kullanıcı adı/şifresi girilmedi (/tablet/ayar)'), { kesin: true });
    const m = new Modem();
    try { await m.giris(k); return await fn(m); } finally { await m.cikis(); }
  };
  const r = await KY.yenile({ modemIle, oku, yaz, rastgeleBayt: (n) => crypto.randomBytes(n), simdi, kaynak: msg.kaynak, bekle: (ms) => new Promise(ok => setTimeout(ok, ms)) });
  kayit = Object.assign(kayit, { zaman: simdi, kaynak: msg.kaynak, ok: r.ok, hata: r.hata || null });
  if (r.ok) { kayit.hata = 0; if (msg.kaynak === 'otomatik') kayit.otoGun = gun; } else kayit.hata = (kayit.hata || 0) + 1;
  yaz('yenileme.json', kayit);
  node.status({ fill: r.ok ? 'green' : 'red', shape: 'dot', text: (r.ok ? 'yenilendi ' : 'OLMADI ') + (msg.kaynak || '') + (r.hata ? ': ' + r.hata.slice(0, 40) : '') });
  return bitir(msg, r);
} catch (e) { return bitir(msg, { ok: false, hata: e.message }); }
finally { context.set('kilit', null); }`.replace('@@MODEM@@', () => modemKodu).replace('@@KY@@', () => yenileKodu);

n('tab', { type: 'tab', label: 'Misafir Wi-Fi', disabled: false, info: 'Misafir Wi-Fi QR kartı. Kaynak misafir-wifi\\build-flow.mjs' });
nodes[0].id = TAB; delete nodes[0].z;
n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 760, y: 140, wires: [] });
const sayfaDugumu = (k, ad, url, dosya, tip, y, cache) => {
  n(k + 'in', { type: 'http in', name: 'GET ' + url, url, method: 'get', upload: false, swaggerDoc: '', x: 150, y, wires: [['mw' + k + 'tp']] });
  n(k + 'tp', { type: 'template', name: dosya, field: 'payload', fieldType: 'msg', format: 'text', syntax: 'plain', template: rd(dosya), output: 'str', x: 350, y, wires: [['mw' + k + 'hd']] });
  n(k + 'hd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: JSON.stringify({ 'content-type': tip, 'cache-control': cache }), tot: 'json' }], x: 540, y, wires: [['mwout']] });
};
sayfaDugumu('s', 'kart', '/misafir', 'sayfa.html', 'text/html; charset=utf-8', 60, 'no-store');
sayfaDugumu('q', 'qr', '/misafir/qr.js', 'qrcode.js', 'application/javascript; charset=utf-8', 110, 'public, max-age=86400');
sayfaDugumu('a', 'ayar', '/misafir/ayar', 'ayar.html', 'text/html; charset=utf-8', 160, 'no-store');
const api = (k, ad, url, method, fn, y, libs) => {
  n(k + 'in', { type: 'http in', name: method.toUpperCase() + ' ' + url, url, method, upload: false, swaggerDoc: '', x: 170, y, wires: [['mw' + k + 'fn']] });
  n(k + 'fn', { type: 'function', name: ad, func: fn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }], x: 420, y, wires: [['mwout']] });
};
api('w', 'wifi (kart okur)', '/misafir/api/wifi', 'get', wifiFn, 230);
api('o', 'ayar oku (şifresiz)', '/misafir/api/ayar', 'get', ayarOkuFn, 280);
api('y', 'ayar kaydet', '/misafir/api/ayar', 'post', ayarYazFn, 330);

n('yin', { type: 'http in', name: 'POST /misafir/api/yenile', url: '/misafir/api/yenile', method: 'post', upload: false, swaggerDoc: '', x: 170, y: 380, wires: [['mwyon']] });
n('yon', { type: 'function', name: 'ön kontrol (ev ağı)', func: onFn, outputs: 2, x: 400, y: 380, wires: [['mwyfn'], ['mwout']] });
n('yti', { type: 'inject', name: 'dakikada bir (gece 04:10 penceresi)', props: [{ p: 'kaynak', v: 'otomatik', vt: 'str' }], repeat: '60', crontab: '', once: false, topic: '', x: 190, y: 430, wires: [['mwyfn']] });
n('yfn', { type: 'function', name: 'şifre yenile', func: yenileFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }, { var: 'crypto', module: 'crypto' }], x: 640, y: 400, wires: [['mwout']] });
n('dui', { type: 'http in', name: 'GET /misafir/api/durum', url: '/misafir/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 170, y: 480, wires: [['mwdfn']] });
n('dfn', { type: 'function', name: 'yenileme durumu', func: durumFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }], x: 400, y: 480, wires: [['mwout']] });
n('mai', { type: 'http in', name: 'POST /misafir/api/modem-ayar', url: '/misafir/api/modem-ayar', method: 'post', upload: false, swaggerDoc: '', x: 190, y: 530, wires: [['mwmafn']] });
n('mafn', { type: 'function', name: 'modem alanlarını kaydet', func: modemAyarFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }], x: 420, y: 530, wires: [['mwout']] });

// iHost UI kartı (Cast için): aynı adresli kart varsa yenisini açmaz.
const kartFn = String.raw`
const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
const cagir = (method, govde) => new Promise((ok, red) => {
  const s = govde ? JSON.stringify(govde) : null;
  const r = http.request({ hostname: '192.168.1.112', port: 80, path: '/open-api/v1/rest/ui/cards', method, timeout: 15000,
    headers: Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, s ? { 'Content-Length': Buffer.byteLength(s) } : {}) }, res => {
    let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ ham: b.slice(0, 200) }); } });
  });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı')));
  if (s) r.write(s); r.end();
});
const SRC = 'http://192.168.1.112:1880/misafir?kart=1';
const liste = await cagir('GET');
const kartlar = (liste && liste.data && (liste.data.card_list || liste.data.cards || liste.data)) || [];
const k = (Array.isArray(kartlar) ? kartlar : []).find(x => JSON.stringify(x).includes('/misafir?kart=1'));
if (k) { flow.set('kart', { durum: 'zaten var', id: k.id || k.card_id }); return null; }
const r = await cagir('POST', { label: 'MİSAFİR WI-FI',
  web_settings: { default: '2×2', dimensions: [{ size: '2×2', src: SRC }, { size: '1×1', src: SRC }], drawer_component: { src: SRC } },
  cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src: SRC }] } });
flow.set('kart', { durum: r && r.error === 0 ? 'oluşturuldu' : 'hata', id: r && r.data && (r.data.id || r.data.card_id), yanit: JSON.stringify(r).slice(0, 200) });
return null;`;
n('kin', { type: 'inject', name: 'kart oluştur', props: [], repeat: '', crontab: '', once: true, onceDelay: '3', topic: '', x: 150, y: 400, wires: [['mwkfn']] });
n('kfn', { type: 'function', name: 'Cast kartını oluştur', func: kartFn, outputs: 0, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }], x: 380, y: 400, wires: [] });
n('kgi', { type: 'http in', name: 'GET /misafir/api/kart', url: '/misafir/api/kart', method: 'get', upload: false, swaggerDoc: '', x: 170, y: 450, wires: [['mwkgf']] });
n('kgf', { type: 'function', name: 'kart durumu', outputs: 1, x: 380, y: 450, func: `msg.headers = {'content-type':'application/json','cache-control':'no-store'};\nmsg.payload = flow.get('kart') || { durum: 'bekliyor' };\nreturn msg;`, wires: [['mwout']] });

const tab = nodes.shift();
const flow = { id: TAB, label: tab.label, disabled: false, info: tab.info, nodes, configs: [] };
fs.writeFileSync(new URL('./flow.json', here), JSON.stringify(flow, null, 1));
console.log('flow.json yazıldı, düğüm:', nodes.length);
if (process.argv[2] === 'yukle') {
  const H = { 'x-otomasyon-token': fs.readFileSync(TOKP, 'utf8').trim(), 'content-type': 'application/json', 'Node-RED-API-Version': 'v1' };
  const var_ = fs.existsSync(IDP) && (await fetch(B + '/flow/' + TAB, { headers: H })).ok;
  const r = var_ ? await fetch(B + '/flow/' + TAB, { method: 'PUT', headers: H, body: JSON.stringify(flow) })
                 : await fetch(B + '/flow', { method: 'POST', headers: H, body: JSON.stringify(flow) });
  const t = await r.text(); console.log(var_ ? 'PUT' : 'POST', r.status, t);
  try { const id = JSON.parse(t).id; if (id && !var_) { fs.writeFileSync(IDP, id); console.log('sekme id:', id); } } catch (e) {}
}
