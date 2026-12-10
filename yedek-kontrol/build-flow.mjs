// Yedek kontrolü — Node-RED sekmesi "Yedek Kontrol". PC'deki günlük yedek (oto-kopya\yedek.ps1) her çalışışında buraya bildirir;
// son BAŞARILI yedek 48 saatten eskiyse (ya da hiç bildirim gelmediyse) Cast Sahne Günlüğü'ne kırmızı "!" yazar ve bir kez anons eder.
//   POST /yedekkontrol/api/kayit   {ok, ad?, kb?, dugum?, hata?}   (yalnız ev ağından; yedek.ps1 gönderir)
//   GET  /yedekkontrol/api/durum   {sonBasari, sonDeneme, sonHata, yasSaat, uyari}   (yalnız ev ağından)
// Uyarı kaydı /data/tema/uyari.json (Bağlantı İzleme ile ortak, son 30) — Cast Sahne Günlüğü zaten okur. Anons: mevcut /anons/api/gonder.
// Mantık yk.js (test.mjs). Hiçbir cihaza dokunmaz. Kullanım: node build-flow.mjs [yukle] · ilk kez POST /flow (id → tab-id.txt), sonra PUT.
// Geri alma: DELETE /flow/<id> (yedek.ps1 bildirimi sessizce başarısız olur, yedek etkilenmez).
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const IDP = new URL('./tab-id.txt', here);
let TAB = fs.existsSync(IDP) ? fs.readFileSync(IDP, 'utf8').trim() : 'yedekkontrol0tab1';
const nodes = [];
const n = (id, o) => { const x = Object.assign({ id: 'yk' + id, z: TAB }, o); nodes.push(x); return x; };
const yk = fs.readFileSync(new URL('./yk.js', here), 'utf8');

const ORTAK = String.raw`
const DIR = '/data/yedekkontrol', UYARI = '/data/tema/uyari.json';
const oku = (f, y) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return y; } };
const yaz = (f, o) => { fs.mkdirSync(f.replace(/\/[^\/]+$/, ''), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
const evAgi = (m) => { const ip = String((m.req && (m.req.ip || (m.req.socket && m.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
  return /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:|f[cd][0-9a-f]{2}:)/i.test(ip); };
const JB = { 'content-type': 'application/json', 'cache-control': 'no-store' };`;

const kayitFn = yk + ORTAK + String.raw`
msg.headers = JB;
if (!evAgi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return [msg, null]; }
const r = YK.kayit(oku(DIR + '/durum.json', {}), msg.payload, Date.now());
if (!r.ok) { msg.statusCode = 400; msg.payload = { ok: false, hata: r.hata }; return [msg, null]; }
yaz(DIR + '/durum.json', r.durum);
msg.statusCode = 200; msg.payload = { ok: true };
return [msg, { payload: 'tetik' }];      // 2. çıkış: durumu hemen değerlendir (düzelme anında görünsün)`;

const durumFn = yk + ORTAK + String.raw`
msg.headers = JB;
if (!evAgi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return msg; }
const d = oku(DIR + '/durum.json', {});
msg.payload = { ok: true, sonBasari: d.sonBasari || null, sonDeneme: d.sonDeneme || null, sonHata: d.sonHata || null, ad: d.ad || null, kb: d.kb, dugum: d.dugum,
  yasSaat: d.sonBasari ? Math.round((Date.now() - d.sonBasari) / 360000) / 10 : null, uyari: !!(d.uyari && d.uyari.aktif), kurulum: d.kurulum || null };
return msg;`;

const tickFn = yk + ORTAK + String.raw`
const simdi = Date.now();
const k = YK.karar({ simdi, durum: oku(DIR + '/durum.json', {}) });
yaz(DIR + '/durum.json', k.durum);
if (k.olay) {
  const g = oku(UYARI, { olaylar: [] });
  g.olaylar = [{ zaman: simdi, ad: k.olay.ad, duzeldi: k.olay.duzeldi }].concat(g.olaylar || []).slice(0, 30);
  yaz(UYARI, g);
}
if (k.anons) {
  const s = JSON.stringify({ metin: k.anons.slice(0, 180), hedef: 'hepsi' });
  await new Promise((ok) => { const q = http.request({ hostname: '127.0.0.1', port: 1880, path: '/anons/api/gonder', method: 'POST', timeout: 20000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) } }, (r) => { r.resume(); r.on('end', ok); }); q.on('error', ok); q.on('timeout', () => { q.destroy(); ok(); }); q.end(s); });
}
const u = k.durum.uyari;
node.status({ fill: u && u.aktif ? 'red' : 'green', shape: 'dot', text: u && u.aktif ? 'UYARI' : (k.durum.sonBasari ? 'son yedek ' + Math.round((simdi - k.durum.sonBasari) / 360000) / 10 + ' sa önce' : 'bildirim bekleniyor') });
return null;`;

n('tab', { type: 'tab', label: 'Yedek Kontrol', disabled: false, info: 'Günlük yedek 2 gündür alınamadıysa Sahne Günlüğü uyarısı. Kaynak yedek-kontrol\\build-flow.mjs' });
nodes[0].id = TAB; delete nodes[0].z;
n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 760, y: 140, wires: [] });
n('kin', { type: 'http in', name: 'POST /yedekkontrol/api/kayit', url: '/yedekkontrol/api/kayit', method: 'post', upload: false, swaggerDoc: '', x: 180, y: 60, wires: [['ykkfn']] });
n('kfn', { type: 'function', name: 'bildirimi kaydet', func: kayitFn, outputs: 2, libs: [{ var: 'fs', module: 'fs' }], x: 420, y: 60, wires: [['ykout'], ['yktfn']] });
n('din', { type: 'http in', name: 'GET /yedekkontrol/api/durum', url: '/yedekkontrol/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 180, y: 120, wires: [['ykdfn']] });
n('dfn', { type: 'function', name: 'durum', func: durumFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }], x: 420, y: 120, wires: [['ykout']] });
n('tin', { type: 'inject', name: '30 dk', props: [], repeat: '1800', crontab: '', once: true, onceDelay: '120', topic: '', x: 150, y: 200, wires: [['yktfn']] });
n('tfn', { type: 'function', name: 'yedek bayat mı', func: tickFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }], x: 420, y: 200, wires: [[]] });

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
