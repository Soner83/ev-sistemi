// Eve Sor — Node-RED sekmesi "Eve Sor". Mevcut hiçbir akışı değiştirmez; yalnız mevcut sayfaların okuma (GET) adreslerini çağırır.
//   GET  /evesor                sohbet sayfası (+ ⚙ ayar bölümü)
//   GET  /evesor/api/durum      {anahtarVar, model, modeller, bugun, limit}
//   POST /evesor/api/ayar       {anahtar?, model?, kisilik? (normal|kahya|komik|sevecen), asistanAdi?, sil?}   (yalnız ev ağından; anahtar HİÇ geri verilmez)
//   POST /evesor/api/sor        {soru, gecmis:[{r:'k'|'a', m}]} → {ok, cevap, model, okunan[], eksik[], kalan}   (yalnız ev ağından)
// Anthropic API anahtarını KULLANICI sayfadan yazar; yalnız iHost'ta /data/evesor/ayar.json (mod 600), git'te YOK.
// Model yalnız okur (araç/komut yok). Günde en çok 60 soru, aynı anda 1 soru. Gönderilenler: soru + ev verisi özeti (cihaz adları/durumları,
// termostat, çıkış/geliş, bağlantı izleme, varlık, kombi, sahne günlüğü). Kamera görüntüsü, şifre, token, modem bilgisi okunmaz/gönderilmez.
// Kullanım: node build-flow.mjs [yukle] · ilk kez POST /flow (id → tab-id.txt), sonra PUT /flow/<id>. Geri alma: DELETE /flow/<id> (+ istersen /data/evesor silinir)
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const IDP = new URL('./tab-id.txt', here);
let TAB = fs.existsSync(IDP) ? fs.readFileSync(IDP, 'utf8').trim() : 'evesor0tab000001';
const nodes = [];
const n = (id, o) => { const x = Object.assign({ id: 'es' + id, z: TAB }, o); nodes.push(x); return x; };
const sor = fs.readFileSync(new URL('./sor.js', here), 'utf8');
const sayfa = fs.readFileSync(new URL('./sayfa.html', here), 'utf8');

const ORTAK = String.raw`
const DIR = '/data/evesor';
const oku = (a, y) => { try { return JSON.parse(fs.readFileSync(DIR + '/' + a, 'utf8')); } catch (e) { return y; } };
const yaz = (a, o, mod) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(DIR + '/' + a, JSON.stringify(o), mod ? { mode: mod } : undefined); if (mod) { try { fs.chmodSync(DIR + '/' + a, mod); } catch (e) {} } };
const evAgi = (m) => { const ip = String((m.req && (m.req.ip || (m.req.socket && m.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
  return /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:|f[cd][0-9a-f]{2}:)/i.test(ip); };
const JB = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const anthropic = (anahtar, govde, ms) => new Promise((ok, red) => {
  const s = JSON.stringify(govde);
  const r = https.request({ hostname: 'api.anthropic.com', port: 443, path: '/v1/messages', method: 'POST', timeout: ms,
    headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(s), 'x-api-key': anahtar, 'anthropic-version': '2023-06-01' } },
    res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} ok({ status: res.statusCode, j }); }); });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); r.write(s); r.end();
});`;

const sorFn = sor + ORTAK + String.raw`
msg.headers = JB;
const son = (kod, o) => { msg.statusCode = kod; msg.payload = o; return msg; };
if (!evAgi(msg)) return son(403, { ok: false, hata: 'yalnız ev ağından' });
const b = msg.payload || {};
const soru = ES.temiz(b.soru, ES.SORU_MAX);
if (!soru) return son(400, { ok: false, hata: 'soru boş' });
const ay = oku('ayar.json', {});
if (!ay.anahtar) return son(409, { ok: false, hata: 'Önce ⚙ Ayar bölümünden Anthropic API anahtarını gir.', anahtarYok: true });
if (context.get('mesgul') && Date.now() - context.get('mesgul') < 60000) return son(429, { ok: false, hata: 'Bir soru işleniyor, birkaç saniye bekle.' });
const sy = ES.sayac(oku('sayac.json', null), ES.bugun(Date.now()));
if (!sy.izin) return son(429, { ok: false, hata: 'Günlük soru sınırına (' + ES.GUNLUK_LIMIT + ') ulaşıldı. Yarın sıfırlanır.' });
context.set('mesgul', Date.now());
try {
  yaz('sayac.json', sy.sayac);
  const al = (yol) => new Promise(ok => {
    const q = http.request({ hostname: '127.0.0.1', port: 1880, path: yol, method: 'GET', timeout: 8000 }, r => { let t = ''; r.on('data', d => t += d); r.on('end', () => { try { ok(r.statusCode === 200 ? JSON.parse(t) : null); } catch (e) { ok(null); } }); });
    q.on('error', () => ok(null)); q.on('timeout', () => { q.destroy(); ok(null); }); q.end();
  });
  const [cihazlar, termostat, cikisgelis, izleme, varlik, kombihava, kombiogren, sahne] = await Promise.all([
    al('/panel/api/devices'), al('/panel/api/termostat'), al('/cikisgelis/api/durum'), al('/izleme/api/kayit?saat=24'),
    al('/varlik/api/durum'), al('/kombihava/api/durum'), al('/kombiogren/api/durum'), al('/tema/api/sahne-log')]);
  const bg = ES.baglam({ zaman: Date.now(), cihazlar, termostat, cikisgelis, izleme, varlik, kombihava, kombiogren, sahne });
  const model = ES.modelGecerli(ay.model) ? ay.model : ES.MODEL;
  const r = await anthropic(ay.anahtar, ES.govde(model, bg.metin, ES.gecmis(b.gecmis), soru, ay.kisilik, ay.asistanAdi), 50000);
  if (r.status !== 200) { node.status({ fill: 'red', shape: 'dot', text: 'API ' + r.status }); return son(502, { ok: false, hata: ES.hata(r.status, r.j) }); }
  const cevap = ES.cevap(r.j);
  if (!cevap) return son(502, { ok: false, hata: 'Boş cevap geldi, tekrar dene.' });
  node.status({ fill: 'green', shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + ' · ' + sy.sayac.n + '/' + ES.GUNLUK_LIMIT });
  return son(200, { ok: true, cevap, model, okunan: bg.okunan, eksik: bg.eksik, kalan: ES.GUNLUK_LIMIT - sy.sayac.n });
} catch (e) { node.status({ fill: 'red', shape: 'dot', text: String(e.message).slice(0, 30) }); return son(502, { ok: false, hata: 'Anthropic\'e ulaşılamadı: ' + String(e.message || e).slice(0, 60) }); }
finally { context.set('mesgul', null); }`;

const ayarFn = sor + ORTAK + String.raw`
msg.headers = JB;
const son = (kod, o) => { msg.statusCode = kod; msg.payload = o; return msg; };
if (!evAgi(msg)) return son(403, { ok: false, hata: 'yalnız ev ağından' });
const b = msg.payload || {};
const ay = oku('ayar.json', {});
if (b.sil === true) { delete ay.anahtar; yaz('ayar.json', ay, 0o600); return son(200, { ok: true, anahtarVar: false, model: ay.model || ES.MODEL }); }
let uyari = null;
if (b.kisilik != null) { if (!ES.kisilikGecerli(b.kisilik)) return son(400, { ok: false, hata: 'üslup geçersiz' }); ay.kisilik = b.kisilik; }
if (b.asistanAdi != null) {
  const ad = String(b.asistanAdi).trim();
  if (ad === '') delete ay.asistanAdi; else if (!ES.adGecerli(ad)) return son(400, { ok: false, hata: 'ad geçersiz (en çok 20 harf; rakam/sembol yok)' }); else ay.asistanAdi = ad;
}
if (b.model != null) { if (!ES.modelGecerli(b.model)) return son(400, { ok: false, hata: 'model geçersiz' }); ay.model = b.model; }
if (b.anahtar != null && b.anahtar !== '') {
  const a = String(b.anahtar).trim();
  if (!ES.anahtarGecerli(a)) return son(400, { ok: false, hata: 'Anahtar biçimi geçersiz (sk-ant-… ile başlamalı, boşluk olmamalı).' });
  // kaydetmeden önce küçük bir deneme (birkaç kuruşluk): reddedilen anahtar kaydedilmez
  try {
    const r = await anthropic(a, { model: ES.modelGecerli(ay.model) ? ay.model : ES.MODEL, max_tokens: 8, messages: [{ role: 'user', content: 'Merhaba' }] }, 25000);
    if (r.status === 401 || r.status === 403) return son(400, { ok: false, hata: ES.hata(r.status, r.j) });
    if (r.status !== 200) uyari = 'Anahtar kaydedildi ama deneme cevabı: ' + ES.hata(r.status, r.j);
  } catch (e) { uyari = 'Anahtar kaydedildi ama Anthropic\'e şu an ulaşılamadı; ilk soruda denenecek.'; }
  ay.anahtar = a;
}
yaz('ayar.json', ay, 0o600);
return son(200, { ok: true, anahtarVar: !!ay.anahtar, model: ay.model || ES.MODEL, kisilik: ES.kisilikGecerli(ay.kisilik) ? ay.kisilik : 'normal', asistanAdi: ay.asistanAdi || '', uyari });`;

const durumFn = sor + ORTAK + String.raw`
msg.headers = JB;
if (!evAgi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return msg; }
const ay = oku('ayar.json', {}), sy = oku('sayac.json', null), bugun = ES.bugun(Date.now());
msg.payload = { ok: true, anahtarVar: !!ay.anahtar, model: ES.modelGecerli(ay.model) ? ay.model : ES.MODEL, modeller: ES.MODELLER,
  bugun: sy && sy.gun === bugun ? sy.n : 0, limit: ES.GUNLUK_LIMIT,
  kisilik: ES.kisilikGecerli(ay.kisilik) ? ay.kisilik : 'normal', kisilikler: Object.keys(ES.KISILIKLER).map(k => ({ id: k, ad: ES.KISILIKLER[k].ad, ac: ES.KISILIKLER[k].ac })), asistanAdi: ay.asistanAdi || '' };
return msg;`;

n('tab', { type: 'tab', label: 'Eve Sor', disabled: false, info: 'Eve Türkçe soru sor: canlı ev verisi + Anthropic API (yalnız okur). Kaynak ev-sor\\build-flow.mjs' });
nodes[0].id = TAB; delete nodes[0].z;
n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 760, y: 140, wires: [] });
n('pin', { type: 'http in', name: 'GET /evesor', url: '/evesor', method: 'get', upload: false, swaggerDoc: '', x: 140, y: 60, wires: [['esptp']] });
n('ptp', { type: 'template', name: 'sayfa.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: sayfa, output: 'str', x: 340, y: 60, wires: [['esphd']] });
n('phd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 530, y: 60, wires: [['esout']] });
n('din', { type: 'http in', name: 'GET /evesor/api/durum', url: '/evesor/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 140, wires: [['esdfn']] });
n('dfn', { type: 'function', name: 'durum', func: durumFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }], x: 400, y: 140, wires: [['esout']] });
n('ain', { type: 'http in', name: 'POST /evesor/api/ayar', url: '/evesor/api/ayar', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 200, wires: [['esafn']] });
n('afn', { type: 'function', name: 'ayar kaydet', func: ayarFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }, { var: 'https', module: 'https' }], x: 400, y: 200, wires: [['esout']] });
n('sin', { type: 'http in', name: 'POST /evesor/api/sor', url: '/evesor/api/sor', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 260, wires: [['essfn']] });
n('sfn', { type: 'function', name: 'eve sor', func: sorFn, outputs: 1, timeout: 0, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }, { var: 'https', module: 'https' }], x: 400, y: 260, wires: [['esout']] });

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
