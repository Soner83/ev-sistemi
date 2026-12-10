// Kombi öğrensin + ön ısıtma — Node-RED sekmesi "Kombi Öğren". Mevcut hiçbir akışı değiştirmez; yalnız mevcut
// /panel/api/termostat ve /panel/api/termostat/hedef adreslerini çağırır (Ev Paneli → Cosa köprüsü).
//   GET  /kombiogren                sayfa (mod, öğrenilen hızlar, programlar, günlük)
//   GET  /kombiogren/api/durum      {mod, oda, hedef, hiz{}, bantlar[], programlar[{…, tahminDk}], onisitma, gunluk[]}
//   POST /kombiogren/api/mod        {mod: kapali|kuru|acik}            (yalnız ev ağından)
//   POST /kombiogren/api/program    {programlar:[{id?,ad,gunler,saat,bitis,derece,acik}]}   (yalnız ev ağından)
// Mantık ogren.js (test.mjs ile sınanır). 5 dk'da bir örnek alır (öğrenme her modda çalışır, hiçbir şey yazmaz).
// VARSAYILAN MOD = "kuru" (deneme): derece değiştirmez, günlüğe "yapardı" yazar. Program yoksa hiçbir şey yapılmaz.
// Kombi Hava ile birlikte çalışır: ön ısıtma sürerken Kombi Hava bekler (/data/kombi-ogren/durum.json → onisitma).
// Kullanım: node build-flow.mjs [yukle] · ilk kez POST /flow (id → tab-id.txt), sonra PUT /flow/<id>. Geri alma: DELETE /flow/<id>
// (geri almadan önce sayfada Kapalı yap: ön ısıtma sürüyorsa Ev derecesini eskisine döndürür)
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const IDP = new URL('./tab-id.txt', here);
let TAB = fs.existsSync(IDP) ? fs.readFileSync(IDP, 'utf8').trim() : 'kombiogren0tab01';
const nodes = [];
const n = (id, o) => { const x = Object.assign({ id: 'ko' + id, z: TAB }, o); nodes.push(x); return x; };
const ogren = fs.readFileSync(new URL('./ogren.js', here), 'utf8');
const sayfa = fs.readFileSync(new URL('./sayfa.html', here), 'utf8');

const ORTAK = String.raw`
const DIR = '/data/kombi-ogren';
const oku = (a, y) => { try { return JSON.parse(fs.readFileSync(DIR + '/' + a, 'utf8')); } catch (e) { return y; } };
const yaz = (a, o) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(DIR + '/' + a, JSON.stringify(o)); };
const evAgi = (m) => { const ip = String((m.req && (m.req.ip || (m.req.socket && m.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
  return /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:|f[cd][0-9a-f]{2}:)/i.test(ip); };
const JB = { 'content-type': 'application/json', 'cache-control': 'no-store' };`;

const tickFn = ogren + ORTAK + String.raw`
// ---- Node-RED işlevi: 5 dk'da bir ----
const istek = (mod, method, host, port, path, govde) => new Promise((ok, red) => {
  const s = govde ? JSON.stringify(govde) : null;
  const r = mod.request({ hostname: host, port, path, method, timeout: 20000, headers: s ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) } : {} },
    res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ ham: b.slice(0, 80) }); } }); });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); if (s) r.write(s); r.end();
});
if (context.get('kilit')) return null; context.set('kilit', Date.now());
try {
  let hv = context.get('hava'), simdi = Date.now();
  if (!hv || simdi - hv.zaman > 25 * 60000) {
    try { const j = await istek(https, 'GET', 'api.open-meteo.com', 443, '/v1/forecast?latitude=40.9&longitude=29.3&current=temperature_2m&timezone=Europe%2FIstanbul');
      if (typeof j.current.temperature_2m === 'number') { hv = { zaman: simdi, dis: j.current.temperature_2m }; context.set('hava', hv); } }
    catch (e) { if (hv && simdi - hv.zaman > 2 * 3600000) hv = null; }
  }
  const dis = hv ? Math.round(hv.dis * 10) / 10 : null;
  let termo = null;
  try { const t = await istek(http, 'GET', '127.0.0.1', 1880, '/panel/api/termostat');
    if (t && typeof t.hedef === 'number') termo = { kontrol: !!t.kontrol, secenek: t.secenek, hedef: t.hedef, sicaklik: typeof t.sicaklik === 'number' ? t.sicaklik : undefined, kombi: !!t.kombi }; } catch (e) {}
  let durum = oku('durum.json', { mod: 'kuru' }), kosular = oku('kosular.json', []);
  // 1) öğren (hiçbir şey yazmaz)
  const o = KO.ornekIsle(durum, { zaman: simdi, oda: termo ? termo.sicaklik : null, kombi: termo ? termo.kombi : false, dis });
  durum = o.durum;
  if (o.kosu) { kosular.push(o.kosu); kosular = kosular.slice(-60); yaz('kosular.json', kosular); }
  // 2) program varsa ön ısıt (mod açıksa)
  const k = KO.karar({ simdi, termo, programlar: oku('program.json', []), durum, dis, kosular });
  let yeni = k.durum, not = k.not;
  if (k.yaz != null) {                               // derece yazılacak: başarısızsa durum değişmez, sonra tekrar denenir
    let ok = false; try { const r = await istek(http, 'POST', '127.0.0.1', 1880, '/panel/api/termostat/hedef', { hedef: k.yaz }); ok = r && r.ok === true; } catch (e) {}
    if (!ok) { yeni = durum; not = 'YAZILAMADI (' + k.yaz + '°), sonra tekrar denenecek'; }
  }
  yeni.son = { zaman: simdi, oda: termo && termo.sicaklik, hedef: termo && termo.hedef, secenek: termo && termo.secenek, kombi: termo && termo.kombi, dis, not };
  yaz('durum.json', yeni);
  const g = oku('gunluk.json', []);
  if (!g.length || g[g.length - 1].not !== not) { g.push({ zaman: simdi, dis, not }); yaz('gunluk.json', g.slice(-60)); }
  const h = KO.hiz(kosular, dis);
  node.status({ fill: yeni.onisitma ? 'green' : yeni.mod === 'acik' ? 'blue' : yeni.mod === 'kuru' ? 'yellow' : 'grey', shape: 'dot', text: yeni.mod + ' · ' + h.hiz + '°/sa (' + h.n + ' koşu) · ' + not.slice(0, 36) });
} catch (e) { node.error(e.message); } finally { context.set('kilit', null); }
return null;`;

const durumFn = ogren + ORTAK + String.raw`
msg.headers = JB;
const d = oku('durum.json', { mod: 'kuru' }), kos = oku('kosular.json', []), prog = oku('program.json', []), g = oku('gunluk.json', []);
const son = d.son || {};
const hz = KO.hiz(kos, son.dis);
msg.payload = { mod: d.mod || 'kuru', zaman: son.zaman, oda: son.oda, hedef: son.hedef, secenek: son.secenek, kombi: son.kombi, dis: son.dis,
  hiz: hz, bantlar: KO.bantlar(kos), kosuSayisi: kos.length, sonKosular: kos.slice(-5).reverse(),
  calisanKosu: d.kosu ? { basla: d.kosu.basla, oda0: d.kosu.oda0, odaSon: d.kosu.odaSon } : null,
  programlar: prog.map(p => Object.assign({}, p, { tahminDk: typeof son.oda === 'number' ? KO.sure(son.oda, p.derece, hz.hiz) : null })),
  onisitma: d.onisitma || null, not: son.not, gunluk: g.slice(-15) };
return msg;`;

const modFn = ORTAK + String.raw`
msg.headers = JB;
if (!evAgi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return [msg, null]; }
const m = msg.payload && msg.payload.mod;
if (!['kapali', 'kuru', 'acik'].includes(m)) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'mod geçersiz' }; return [msg, null]; }
const d = oku('durum.json', { mod: 'kuru' }); d.mod = m; yaz('durum.json', d);
msg.statusCode = 200; msg.payload = { ok: true, mod: m };
return [msg, { payload: 'tetik' }];     // 2. çıkış: kararı hemen çalıştır (kapatınca ön ısıtmayı geri alır)`;

const progFn = ogren + ORTAK + String.raw`
msg.headers = JB;
if (!evAgi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return [msg, null]; }
const r = KO.programTemizle(msg.payload && msg.payload.programlar);
if (!r.ok) { msg.statusCode = 400; msg.payload = { ok: false, hata: r.hata }; return [msg, null]; }
yaz('program.json', r.liste);
msg.statusCode = 200; msg.payload = { ok: true, programlar: r.liste };
return [msg, { payload: 'tetik' }];`;

n('tab', { type: 'tab', label: 'Kombi Öğren', disabled: false, info: 'Kombi ısınma hızını öğrenir; programlı saate hazır olacak şekilde ön ısıtır. Kaynak kombi-ogren\\build-flow.mjs · varsayılan mod: deneme' });
nodes[0].id = TAB; delete nodes[0].z;
n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 760, y: 140, wires: [] });
n('pin', { type: 'http in', name: 'GET /kombiogren', url: '/kombiogren', method: 'get', upload: false, swaggerDoc: '', x: 150, y: 60, wires: [['koptp']] });
n('ptp', { type: 'template', name: 'sayfa.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: sayfa, output: 'str', x: 350, y: 60, wires: [['kophd']] });
n('phd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 540, y: 60, wires: [['koout']] });
n('din', { type: 'http in', name: 'GET /kombiogren/api/durum', url: '/kombiogren/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 170, y: 140, wires: [['kodfn']] });
n('dfn', { type: 'function', name: 'durum', func: durumFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }], x: 400, y: 140, wires: [['koout']] });
n('min', { type: 'http in', name: 'POST /kombiogren/api/mod', url: '/kombiogren/api/mod', method: 'post', upload: false, swaggerDoc: '', x: 170, y: 200, wires: [['komfn']] });
n('mfn', { type: 'function', name: 'mod kaydet', func: modFn, outputs: 2, libs: [{ var: 'fs', module: 'fs' }], x: 400, y: 200, wires: [['koout'], ['kotfn']] });
n('rin', { type: 'http in', name: 'POST /kombiogren/api/program', url: '/kombiogren/api/program', method: 'post', upload: false, swaggerDoc: '', x: 180, y: 260, wires: [['koprfn']] });
n('prfn', { type: 'function', name: 'program kaydet', func: progFn, outputs: 2, libs: [{ var: 'fs', module: 'fs' }], x: 410, y: 260, wires: [['koout'], ['kotfn']] });
n('tin', { type: 'inject', name: '5 dk', props: [], repeat: '300', crontab: '', once: true, onceDelay: '50', topic: '', x: 150, y: 330, wires: [['kotfn']] });
n('tfn', { type: 'function', name: 'öğren + ön ısıt', func: tickFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }, { var: 'https', module: 'https' }], x: 400, y: 330, wires: [[]] });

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
