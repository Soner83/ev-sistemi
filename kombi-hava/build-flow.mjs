// Kombi · dış havaya göre derece — Node-RED sekmesi "Kombi Hava". Mevcut hiçbir akışı değiştirmez; yalnız mevcut
// /panel/api/termostat ve /panel/api/termostat/hedef adreslerini çağırır (Ev Paneli → Cosa köprüsü).
//   GET  /kombihava               durum + mod düğmeleri (sayfa.html)
//   GET  /kombihava/api/durum     {mod, dis, bant, taban, hedef, secenek, gunluk[]}
//   POST /kombihava/api/mod {mod} kapali | kuru | acik   (yalnız ev ağından)
// Kural mantığı mantik.js (test.mjs ile sınanır). VARSAYILAN MOD = "kuru" (deneme): derece değiştirmez, yalnız günlüğe "yapardı" yazar.
// Kullanım: node build-flow.mjs [yukle] · ilk kez POST /flow (id → tab-id.txt), sonra PUT /flow/<id>. Geri alma: DELETE /flow/<id>
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const IDP = new URL('./tab-id.txt', here);
let TAB = fs.existsSync(IDP) ? fs.readFileSync(IDP, 'utf8').trim() : 'kombihava0tab001';
const nodes = [];
const n = (id, o) => { const x = Object.assign({ id: 'kh' + id, z: TAB }, o); nodes.push(x); return x; };
const mantik = fs.readFileSync(new URL('./mantik.js', here), 'utf8');
const sayfa = fs.readFileSync(new URL('./sayfa.html', here), 'utf8');

const tickFn = mantik + String.raw`
// ---- Node-RED işlevi: 10 dk'da bir ----
const DIR = '/data/kombi-hava', DS = DIR + '/durum.json', GS = DIR + '/gunluk.json';
const oku = (f, y) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return y; } };
const yaz = (f, o) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
const istek = (mod, method, host, port, path, govde) => new Promise((ok, red) => {
  const s = govde ? JSON.stringify(govde) : null;
  const r = mod.request({ hostname: host, port, path, method, timeout: 20000, headers: s ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) } : {} },
    res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ ham: b.slice(0, 80) }); } }); });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); if (s) r.write(s); r.end();
});
if (context.get('kilit')) return null; context.set('kilit', Date.now());
try {
  // Hava: 25 dk önbellek (Open-Meteo, evin koordinatı). Değer = şimdi ile sonraki 3 saatin ortalaması.
  let hv = context.get('hava'), simdi = Date.now();
  if (!hv || simdi - hv.zaman > 25 * 60000) {
    try {
      const j = await istek(https, 'GET', 'api.open-meteo.com', 443, '/v1/forecast?latitude=40.9&longitude=29.3&current=temperature_2m&hourly=temperature_2m&forecast_days=2&timezone=Europe%2FIstanbul');
      const sa = (j.current.time || '').slice(0, 13), i = j.hourly.time.findIndex(x => x.slice(0, 13) === sa);
      const dl = [j.current.temperature_2m].concat(i >= 0 ? j.hourly.temperature_2m.slice(i + 1, i + 4) : []).filter(x => typeof x === 'number');
      hv = { zaman: simdi, dis: dl.reduce((a, b) => a + b, 0) / dl.length, simdiDis: j.current.temperature_2m };
      context.set('hava', hv);
    } catch (e) { if (hv && simdi - hv.zaman > 2 * 3600000) hv = null; }
  }
  const dis = hv ? Math.round(hv.dis * 10) / 10 : null;
  let termo = null; try { const t = await istek(http, 'GET', '127.0.0.1', 1880, '/panel/api/termostat'); if (t && typeof t.hedef === 'number') termo = { kontrol: !!t.kontrol, secenek: t.secenek, hedef: t.hedef }; } catch (e) {}
  const durum = oku(DS, { mod: 'kuru' });
  const baskin = !!(oku('/data/kombi-ogren/durum.json', {}).onisitma);      // Kombi Öğren ön ısıtması sürüyorsa dokunma
  const k = KH.karar({ dis, termo, durum, simdi, baskin });
  let yeni = k.durum, not = k.not;
  if (k.yaz != null) {                               // derece yazılacak: başarısızsa durum değişmez
    let ok = false; try { const r = await istek(http, 'POST', '127.0.0.1', 1880, '/panel/api/termostat/hedef', { hedef: k.yaz }); ok = r && r.ok === true; } catch (e) {}
    if (!ok) { yeni = durum; yeni.bant = k.durum.bant; not = 'YAZILAMADI (' + k.yaz + '°), sonra tekrar denenecek'; }
  }
  yeni.son = { zaman: simdi, dis, hedef: termo && termo.hedef, secenek: termo && termo.secenek, not };
  yaz(DS, yeni);
  const g = oku(GS, []);
  if (!g.length || g[g.length - 1].not !== not) { g.push({ zaman: simdi, dis, not }); yaz(GS, g.slice(-60)); }
  node.status({ fill: yeni.mod === 'acik' ? 'green' : yeni.mod === 'kuru' ? 'yellow' : 'grey', shape: 'dot', text: yeni.mod + ' · ' + (dis == null ? '?' : dis + '°') + ' · ' + not.slice(0, 40) });
} catch (e) { node.error(e.message); } finally { context.set('kilit', null); }
return null;`;

const durumFn = String.raw`
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const oku = (f, y) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return y; } };
const d = oku('/data/kombi-hava/durum.json', { mod: 'kuru' }), g = oku('/data/kombi-hava/gunluk.json', []);
const AD = ['çok soğuk', 'soğuk', 'ılıman', 'ılık', 'sıcak'];
msg.payload = { mod: d.mod || 'kuru', dis: d.son && d.son.dis, bant: AD[d.bant], hedef: d.son && d.son.hedef, secenek: d.son && d.son.secenek,
  taban: typeof d.taban === 'number' ? d.taban : (d.son && d.son.hedef), uygulanan: d.uygulanan, not: d.son && d.son.not, gunluk: g.slice(-15) };
return msg;`;

const modFn = String.raw`
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
const ev = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:|f[cd][0-9a-f]{2}:)/i.test(ip);
if (!ev) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return [msg, null]; }
const m = msg.payload && msg.payload.mod;
if (!['kapali', 'kuru', 'acik'].includes(m)) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'mod geçersiz' }; return [msg, null]; }
let d = {}; try { d = JSON.parse(fs.readFileSync('/data/kombi-hava/durum.json', 'utf8')); } catch (e) {}
d.mod = m; if (m !== 'acik') d.duraklatBitis = 0;
fs.mkdirSync('/data/kombi-hava', { recursive: true }); fs.writeFileSync('/data/kombi-hava/durum.json', JSON.stringify(d));
msg.statusCode = 200; msg.payload = { ok: true, mod: m };
return [msg, { payload: 'tetik' }];     // 2. çıkış: kararı hemen çalıştır`;

n('tab', { type: 'tab', label: 'Kombi Hava', disabled: false, info: 'Dış havaya göre kombi derecesi. Kaynak kombi-hava\\build-flow.mjs · varsayılan mod: deneme' });
nodes[0].id = TAB; delete nodes[0].z;
n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 760, y: 140, wires: [] });
n('pin', { type: 'http in', name: 'GET /kombihava', url: '/kombihava', method: 'get', upload: false, swaggerDoc: '', x: 150, y: 60, wires: [['khptp']] });
n('ptp', { type: 'template', name: 'sayfa.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: sayfa, output: 'str', x: 350, y: 60, wires: [['khphd']] });
n('phd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 540, y: 60, wires: [['khout']] });
n('din', { type: 'http in', name: 'GET /kombihava/api/durum', url: '/kombihava/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 170, y: 140, wires: [['khdfn']] });
n('dfn', { type: 'function', name: 'durum', func: durumFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }], x: 400, y: 140, wires: [['khout']] });
n('min', { type: 'http in', name: 'POST /kombihava/api/mod', url: '/kombihava/api/mod', method: 'post', upload: false, swaggerDoc: '', x: 170, y: 200, wires: [['khmfn']] });
n('mfn', { type: 'function', name: 'mod kaydet', func: modFn, outputs: 2, libs: [{ var: 'fs', module: 'fs' }], x: 400, y: 200, wires: [['khout'], ['khtfn']] });
n('tin', { type: 'inject', name: '10 dk', props: [], repeat: '600', crontab: '', once: true, onceDelay: '60', topic: '', x: 150, y: 270, wires: [['khtfn']] });
n('tfn', { type: 'function', name: 'dış havaya göre karar', func: tickFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }, { var: 'https', module: 'https' }], x: 400, y: 270, wires: [[]] });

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
