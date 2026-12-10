// Özel gün kutlaması — Node-RED sekmesi "Özel Günler". Doğum günü / yıl dönümü / özel günlerde sabah Nest anonsu (+ isteğe bağlı ışık gösterisi).
//   GET  /ozelgun                  sayfa (günleri ekle/sil, dene, ışık seçimi)
//   GET  /ozelgun/api/durum        {aktif, gunler[], isikAcik, isikler[], bugun[], gunluk[]}      (yalnız ev ağından)
//   GET  /ozelgun/api/isiklar      renkli (color-rgb) ışıklar [{sn, ad, online}]                  (yalnız ev ağından)
//   GET  /ozelgun/api/bugun        {var, olaylar:[{ad, metin}]}  — Evim sayfasındaki 🎉 şerit için (yalnız ev ağından)
//   POST /ozelgun/api/kaydet       {gunler?, aktif?, isikAcik?, isikler?}                          (yalnız ev ağından)
//   POST /ozelgun/api/dene {id}    kutlamayı hemen yap (anons + ışık seçiliyse gösteri); 30 sn'de bir
// Mantık og.js (test.mjs). Anons: mevcut /anons/api/gonder. Işık: mevcut PUT /panel/api/devices/:id (renk), ÖNCEKİ durum (açık/kapalı, parlaklık, renk)
// kaydedilip gösteriden sonra geri yazılır; yarım kalırsa 5 dk'lık bekçi geri yazar. Işık gösterisi varsayılan KAPALI; en çok 2 ışık, ~50 sn, yalnız 08:00–22:00.
// Veri: /data/ozelgun/ (gunler.json, ayar.json, durum.json, gunluk.json, isik-geri.json) — yalnız iHost'ta.
// Kullanım: node build-flow.mjs [yukle] · ilk kez POST /flow (id → tab-id.txt), sonra PUT /flow/<id>. Geri alma: DELETE /flow/<id>
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const IDP = new URL('./tab-id.txt', here);
let TAB = fs.existsSync(IDP) ? fs.readFileSync(IDP, 'utf8').trim() : 'ozelgun0tab00001';
const nodes = [];
const n = (id, o) => { const x = Object.assign({ id: 'og' + id, z: TAB }, o); nodes.push(x); return x; };
const og = fs.readFileSync(new URL('./og.js', here), 'utf8');
const sayfa = fs.readFileSync(new URL('./sayfa.html', here), 'utf8');

const ORTAK = String.raw`
const DIR = '/data/ozelgun';
const oku = (a, y) => { try { return JSON.parse(fs.readFileSync(DIR + '/' + a, 'utf8')); } catch (e) { return y; } };
const yaz = (a, o) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(DIR + '/' + a, JSON.stringify(o)); };
const evAgi = (m) => { const ip = String((m.req && (m.req.ip || (m.req.socket && m.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
  return /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:|f[cd][0-9a-f]{2}:)/i.test(ip); };
const JB = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const iste = (method, yol, govde) => new Promise((ok) => {
  const s = govde ? JSON.stringify(govde) : null;
  const q = http.request({ hostname: '127.0.0.1', port: 1880, path: yol, method, timeout: 15000, headers: s ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) } : {} },
    (r) => { let t = ''; r.on('data', (d) => t += d); r.on('end', () => { try { ok(JSON.parse(t)); } catch (e) { ok(null); } }); });
  q.on('error', () => ok(null)); q.on('timeout', () => { q.destroy(); ok(null); }); if (s) q.write(s); q.end();
});
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const anons = (metin) => iste('POST', '/anons/api/gonder', { metin: String(metin).slice(0, 180), hedef: 'hepsi' });
const gunlukEkle = (not, ad) => { const g = oku('gunluk.json', []); g.push({ zaman: Date.now(), ad, not }); yaz('gunluk.json', g.slice(-30)); };
// ---- ışık gösterisi: önceki durumu kaydet → renk döngüsü → geri yaz ----
const RENK = [[255, 40, 40], [255, 160, 20], [255, 230, 40], [40, 220, 90], [40, 170, 255], [160, 80, 255], [255, 80, 180]];
const sec = (st) => { const o = {}; for (const k of ['power', 'brightness', 'color-rgb', 'color-temperature']) if (st && st[k]) o[k] = st[k]; return o; };
const sil = () => { try { fs.unlinkSync(DIR + '/isik-geri.json'); } catch (e) {} };
async function geriYaz(x) {
  const f = Object.assign({}, x.state); delete f.power; const acikti = x.state.power && x.state.power.powerState === 'on';
  if (acikti) await iste('PUT', '/panel/api/devices/' + encodeURIComponent(x.sn), { state: Object.assign({ power: { powerState: 'on' } }, f) });
  else { if (Object.keys(f).length) await iste('PUT', '/panel/api/devices/' + encodeURIComponent(x.sn), { state: Object.assign({ power: { powerState: 'on' } }, f) }); await iste('PUT', '/panel/api/devices/' + encodeURIComponent(x.sn), { state: { power: { powerState: 'off' } } }); }
}
async function bekci() {                      // yarım kalmış gösteri varsa (çökme/yeniden başlama) önceki durumu geri yaz
  const g = oku('isik-geri.json', null); if (!g || Date.now() - g.zaman < 3 * 60000 || global.get('ozelgunGosteri')) return;
  for (const x of g.isiklar) await geriYaz(x); sil(); gunlukEkle('yarım kalan ışık gösterisi geri alındı', 'bekçi');
}
async function gosteri(sns) {
  if (global.get('ozelgunGosteri') && Date.now() - global.get('ozelgunGosteri') < 120000) return 'başka gösteri sürüyor';
  const l = await iste('GET', '/panel/api/devices'); const liste = (l && l.data && l.data.device_list) || [];
  const secilen = liste.filter((d) => sns.includes(d.serial_number) && d.online !== false && (d.capabilities || []).some((c) => c.capability === 'color-rgb')).slice(0, 2);
  if (!secilen.length) return 'ışık bulunamadı ya da çevrimdışı';
  const geri = secilen.map((d) => ({ sn: d.serial_number, state: sec(d.state) }));
  global.set('ozelgunGosteri', Date.now()); yaz('isik-geri.json', { zaman: Date.now(), isiklar: geri });
  try {
    for (let i = 0; i < 12; i++) {
      const c = RENK[i % RENK.length];
      for (const d of secilen) await iste('PUT', '/panel/api/devices/' + encodeURIComponent(d.serial_number), { state: { power: { powerState: 'on' }, brightness: { brightness: 80 }, 'color-rgb': { red: c[0], green: c[1], blue: c[2] } } });
      await bekle(4000);
    }
  } finally { for (const x of geri) await geriYaz(x); sil(); global.set('ozelgunGosteri', null); }
  return 'ışık gösterisi tamam';
}
async function kutla(g, ay) {                 // g = {id, ad, metin, isik}
  const isikVar = g.isik && ay.isikAcik && (ay.isikler || []).length;
  const [, s] = await Promise.all([anons(g.metin), isikVar ? gosteri(ay.isikler).catch((e) => 'ışık hatası: ' + e.message) : Promise.resolve(null)]);
  gunlukEkle(g.metin + (s ? ' · ' + s : ''), g.ad);
}`;

const tickFn = og + ORTAK + String.raw`
const simdi = Date.now(), ay = oku('ayar.json', {});
await bekci();
const k = OG.karar({ simdi, gunler: oku('gunler.json', []), durum: oku('durum.json', {}), aktif: ay.aktif !== false });
yaz('durum.json', k.durum);
for (const g of k.gonder) await kutla(g, ay);
node.status({ fill: k.gonder.length ? 'green' : 'grey', shape: 'dot', text: k.gonder.length ? '🎉 ' + k.gonder[0].ad : 'bugün kutlama yok' });
return null;`;

const kaydetFn = og + ORTAK + String.raw`
msg.headers = JB;
const son = (kod, o) => { msg.statusCode = kod; msg.payload = o; return msg; };
if (!evAgi(msg)) return son(403, { ok: false, hata: 'yalnız ev ağından' });
const b = msg.payload || {}, ay = oku('ayar.json', {});
if (b.gunler !== undefined) { const r = OG.temizle(b.gunler); if (!r.ok) return son(400, { ok: false, hata: r.hata }); yaz('gunler.json', r.liste); }
if (b.aktif !== undefined) ay.aktif = b.aktif !== false;
if (b.isikAcik !== undefined) ay.isikAcik = b.isikAcik === true;
if (b.isikler !== undefined) {
  if (!Array.isArray(b.isikler) || b.isikler.length > 2 || b.isikler.some((x) => !/^[A-Za-z0-9_\-.]{1,64}$/.test(String(x)))) return son(400, { ok: false, hata: 'en çok 2 ışık seçilebilir' });
  ay.isikler = b.isikler.map(String);
}
yaz('ayar.json', ay);
return son(200, { ok: true, gunler: oku('gunler.json', []), aktif: ay.aktif !== false, isikAcik: ay.isikAcik === true, isikler: ay.isikler || [] });`;

const durumFn = og + ORTAK + String.raw`
msg.headers = JB;
if (!evAgi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return msg; }
const ay = oku('ayar.json', {}), gunler = oku('gunler.json', []), ist = OG.ist(Date.now());
msg.payload = { ok: true, aktif: ay.aktif !== false, isikAcik: ay.isikAcik === true, isikler: ay.isikler || [], gunler,
  bugun: OG.bugunku(gunler, ist).map((o) => ({ id: o.id, ad: o.ad, metin: OG.metin(o, ist) })), gunluk: oku('gunluk.json', []).slice(-8) };
return msg;`;

const bugunFn = og + ORTAK + String.raw`
msg.headers = JB;
if (!evAgi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return msg; }
const ay = oku('ayar.json', {}), ist = OG.ist(Date.now()), l = ay.aktif === false ? [] : OG.bugunku(oku('gunler.json', []), ist);
msg.payload = { ok: true, var: l.length > 0, olaylar: l.map((o) => ({ ad: o.ad, tur: o.tur, metin: OG.metin(o, ist).replace(/^(Günaydın|Merhaba)! /, '') })) };
return msg;`;

const isiklarFn = ORTAK + String.raw`
msg.headers = JB;
if (!evAgi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return msg; }
const l = await iste('GET', '/panel/api/devices'), liste = (l && l.data && l.data.device_list) || [];
msg.payload = { ok: !!l, isiklar: liste.filter((d) => (d.capabilities || []).some((c) => c.capability === 'color-rgb')).map((d) => ({ sn: d.serial_number, ad: d.name, online: d.online !== false })) };
return msg;`;

const deneFn = og + ORTAK + String.raw`
msg.headers = JB;
const son = (kod, o) => { msg.statusCode = kod; msg.payload = o; return msg; };
if (!evAgi(msg)) return son(403, { ok: false, hata: 'yalnız ev ağından' });
if (context.get('son') && Date.now() - context.get('son') < 30000) return son(429, { ok: false, hata: '30 saniyede bir denenebilir' });
const o = oku('gunler.json', []).find((x) => x.id === (msg.payload && msg.payload.id));
if (!o) return son(404, { ok: false, hata: 'gün bulunamadı (önce Kaydet)' });
context.set('son', Date.now());
const ay = oku('ayar.json', {}), ist = OG.ist(Date.now()), simdi = ist.dk >= 480 && ist.dk < OG.SON_SAAT * 60;
await kutla({ id: o.id, ad: o.ad, metin: OG.metin(o, ist), isik: o.isik && simdi }, ay);       // ışık gösterisi gece yapılmaz
return son(200, { ok: true, metin: OG.metin(o, ist), isik: !!(o.isik && ay.isikAcik && (ay.isikler || []).length && simdi) });`;

n('tab', { type: 'tab', label: 'Özel Günler', disabled: false, info: 'Doğum günü / yıl dönümü kutlaması: sabah Nest anonsu + isteğe bağlı ışık gösterisi. Kaynak ozel-gun\\build-flow.mjs' });
nodes[0].id = TAB; delete nodes[0].z;
const L = [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }];
n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 780, y: 140, wires: [] });
n('pin', { type: 'http in', name: 'GET /ozelgun', url: '/ozelgun', method: 'get', upload: false, swaggerDoc: '', x: 140, y: 60, wires: [['ogptp']] });
n('ptp', { type: 'template', name: 'sayfa.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: sayfa, output: 'str', x: 340, y: 60, wires: [['ogphd']] });
n('phd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 530, y: 60, wires: [['ogout']] });
const api = (k, ad, url, yontem, func, y) => { n(k + 'i', { type: 'http in', name: yontem.toUpperCase() + ' ' + url, url, method: yontem, upload: false, swaggerDoc: '', x: 170, y, wires: [['og' + k + 'f']] });
  n(k + 'f', { type: 'function', name: ad, func, outputs: 1, timeout: 0, libs: L, x: 420, y, wires: [['ogout']] }); };
api('d', 'durum', '/ozelgun/api/durum', 'get', durumFn, 140);
api('b', 'bugün', '/ozelgun/api/bugun', 'get', bugunFn, 200);
api('s', 'ışıklar', '/ozelgun/api/isiklar', 'get', isiklarFn, 260);
api('k', 'kaydet', '/ozelgun/api/kaydet', 'post', kaydetFn, 320);
api('e', 'dene', '/ozelgun/api/dene', 'post', deneFn, 380);
n('tin', { type: 'inject', name: '5 dk', props: [], repeat: '300', crontab: '', once: true, onceDelay: '90', topic: '', x: 150, y: 450, wires: [['ogtfn']] });
n('tfn', { type: 'function', name: 'bugün kutlama var mı', func: tickFn, outputs: 1, timeout: 0, libs: L, x: 430, y: 450, wires: [[]] });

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
