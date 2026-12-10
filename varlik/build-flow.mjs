// Evde kimse var mı — modemin bağlı cihaz listesinden seçilen telefonların varlığına göre GELİŞ (ve ayrı anahtarla ÇIKIŞ) otomatiği.
// Node-RED sekmesi "Varlık". Mevcut akışlara dokunmaz; yalnız mevcut /cikisgelis/api/calistir adresini çağırır. Varsayılan mod DENEME (eylem yok).
//   GET  /varlik                sayfa (durum, mod, telefon seçimi, günlük)
//   GET  /varlik/api/durum      {mod, cikis, kimde, telefonlar[], sonGorulen, gunluk[]}
//   GET  /varlik/api/cihazlar   modemden bağlı cihazlar (yalnız ev ağından)
//   POST /varlik/api/ayar       {mod?, cikis?, telefonlar?} (yalnız ev ağından)
// Kural mantığı varlik.js (test.mjs). Modem istemcisi Tablet İnternet'inkinden kesilip gömülür; onun kayıtlı modem kimliği kullanılır.
// Kullanım: node build-flow.mjs [yukle] · ilk kez POST /flow (id → tab-id.txt), sonra PUT /flow/<id>. Geri alma: DELETE /flow/<id>
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const IDP = new URL('./tab-id.txt', here);
let TAB = fs.existsSync(IDP) ? fs.readFileSync(IDP, 'utf8').trim() : 'varlik0tab0000001';
const nodes = [];
const n = (id, o) => { const x = Object.assign({ id: 'va' + id, z: TAB }, o); nodes.push(x); return x; };
const modemKodu = (() => { const k = fs.readFileSync(new URL('../tablet-internet/build-flow.mjs', here), 'utf8'); return k.slice(k.indexOf('function istek('), k.indexOf('// Tek seferde')); })();
const kvKodu = fs.readFileSync(new URL('./varlik.js', here), 'utf8');
const sayfa = fs.readFileSync(new URL('./sayfa.html', here), 'utf8');

const ORTAK = String.raw`
const DIR = '/data/varlik';
const oku = (a, v) => { try { return JSON.parse(fs.readFileSync(DIR + '/' + a, 'utf8')); } catch (e) { return v; } };
const yaz = (a, o) => { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(DIR + '/' + a, JSON.stringify(o)); };
const evAgi = (m) => { const ip = String((m.req && (m.req.ip || (m.req.socket && m.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
  return /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|127\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fe80:|f[cd][0-9a-f]{2}:)/i.test(ip); };
const JB = { 'content-type': 'application/json', 'cache-control': 'no-store' };`;

const tickFn = ORTAK + String.raw`
const PROFIL = '';
@@MODEM@@
@@KV@@
const istek2 = (method, path, govde) => new Promise((ok, red) => { const s = govde ? JSON.stringify(govde) : null;
  const r = http.request({ hostname: '127.0.0.1', port: 1880, path, method, timeout: 30000, headers: s ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) } : {} },
    res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({}); } }); });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); if (s) r.write(s); r.end(); });
const modemOku = async () => {
  const k = oku('../tablet-internet/kimlik.json', null); if (!k) throw new Error('modem kimliği yok (/tablet/ayar)');
  const m = new Modem(); try { await m.giris(k); return await m.islem('gl', 'DEV2_HOST_ENTRY'); } finally { await m.cikis(); }
};
if (msg && msg.sadeceListe) {                                   // GET /varlik/api/cihazlar
  if (!evAgi(msg)) { msg.statusCode = 403; msg.headers = JB; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return msg; }
  try { const ham = await modemOku(); const a = oku('alanlar.json', {});
    msg.statusCode = 200; msg.headers = JB; msg.payload = { ok: true, cihazlar: KV.cihazlar(ham, a), alanlar: ham && ham[0] ? Object.keys(ham[0]) : [] }; }
  catch (e) { msg.statusCode = 500; msg.headers = JB; msg.payload = { ok: false, hata: e.message }; }
  return msg;
}
if (context.get('kilit') && Date.now() - context.get('kilit') < 120000) return null; context.set('kilit', Date.now());
try {
  const ayar = oku('ayar.json', { mod: 'kuru', cikis: false, telefonlar: [] });
  const durum = Object.assign({ mod: ayar.mod || 'kuru', cikis: !!ayar.cikis }, oku('durum.json', {}), { mod: ayar.mod || 'kuru', cikis: !!ayar.cikis });
  const simdi = Date.now();
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':');
  const dkGun = Number(hm[0]) * 60 + Number(hm[1]);
  const tel = (ayar.telefonlar || []).map(t => t.mac);
  if (durum.mod === 'kapali' || !tel.length) { yaz('durum.json', durum); node.status({ fill: 'grey', shape: 'dot', text: durum.mod === 'kapali' ? 'kapalı' : 'telefon seçilmedi' }); return null; }
  let liste = null; try { liste = KV.cihazlar(await modemOku(), oku('alanlar.json', {})); } catch (e) { node.warn('modem okunamadı: ' + e.message); }
  let cg = null; try { const x = await istek2('GET', '/cikisgelis/api/durum'); if (x && x.mod) cg = { mod: x.mod, zaman: x.zaman }; } catch (e) {}
  const k = KV.karar({ durum, telefonlar: tel, liste, simdi, dkGun, cikisGelis: cg });
  let not = k.not, yeni = k.durum;
  if (k.eylem) {
    let ok = false; try { const r = await istek2('POST', '/cikisgelis/api/calistir', { mod: k.eylem }); ok = !!(r && r.ok); } catch (e) {}
    not = (ok ? 'ÇALIŞTIRILDI: ' : 'ÇALIŞTIRILAMADI: ') + k.eylem.toUpperCase() + ' — ' + not;
    if (!ok) { yeni = Object.assign({}, durum, { kimde: durum.kimde }); }
  }
  yeni.telefonlar = (ayar.telefonlar || []).map(t => ({ mac: t.mac, ad: t.ad, aktif: (yeni.gorulen || []).indexOf(t.mac) >= 0 }));
  yaz('durum.json', yeni);
  if (not) { const g = oku('gunluk.json', []); if (!g.length || g[g.length - 1].not !== not) { g.push({ zaman: simdi, not }); yaz('gunluk.json', g.slice(-60)); } }
  node.status({ fill: yeni.mod === 'acik' ? 'green' : 'yellow', shape: 'dot', text: yeni.mod + ' · ' + (yeni.kimde || '?') + (not ? ' · ' + String(not).slice(0, 36) : '') });
} catch (e) { node.error(e.message); } finally { context.set('kilit', null); }
return null;`.replace('@@MODEM@@', () => modemKodu).replace('@@KV@@', () => kvKodu);

const durumFn = ORTAK + String.raw`
const d = oku('durum.json', {}), a = oku('ayar.json', { mod: 'kuru', cikis: false, telefonlar: [] });
msg.headers = JB;
msg.payload = { mod: a.mod || 'kuru', cikis: !!a.cikis, kimde: d.kimde, sonGorulen: d.sonGorulen,
  telefonlar: (a.telefonlar || []).map(t => ({ mac: t.mac, ad: t.ad, aktif: (d.gorulen || []).indexOf(t.mac) >= 0 })), gunluk: oku('gunluk.json', []).slice(-15) };
return msg;`;

const ayarFn = ORTAK + String.raw`
msg.headers = JB;
if (!evAgi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'yalnız ev ağından' }; return msg; }
const g = msg.payload || {}, a = oku('ayar.json', { mod: 'kuru', cikis: false, telefonlar: [] });
if (g.mod !== undefined) { if (!['kapali', 'kuru', 'acik'].includes(g.mod)) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'mod geçersiz' }; return msg; } a.mod = g.mod; }
if (g.cikis !== undefined) a.cikis = !!g.cikis;
if (g.telefonlar !== undefined) {
  if (!Array.isArray(g.telefonlar) || g.telefonlar.length > 8) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'en çok 8 telefon' }; return msg; }
  const t = []; for (const x of g.telefonlar) { const m = String((x && x.mac) || '').toUpperCase().replace(/[^0-9A-F]/g, ''); if (m.length !== 12) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'MAC geçersiz' }; return msg; }
    t.push({ mac: m.match(/../g).join(':'), ad: String((x && x.ad) || '').slice(0, 40) }); }
  a.telefonlar = t;
}
yaz('ayar.json', a);
msg.statusCode = 200; msg.payload = { ok: true };
return [msg, { payload: 'tetik' }];`;

n('tab', { type: 'tab', label: 'Varlık', disabled: false, info: 'Evde kimse var mı (modem bağlı cihaz listesi) → otomatik Geliş/Çıkış. Kaynak varlik\\build-flow.mjs · varsayılan: deneme' });
nodes[0].id = TAB; delete nodes[0].z;
n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 780, y: 140, wires: [] });
n('pin', { type: 'http in', name: 'GET /varlik', url: '/varlik', method: 'get', upload: false, swaggerDoc: '', x: 140, y: 60, wires: [['vaptp']] });
n('ptp', { type: 'template', name: 'sayfa.html', field: 'payload', fieldType: 'msg', format: 'text', syntax: 'plain', template: sayfa, output: 'str', x: 330, y: 60, wires: [['vaphd']] });
n('phd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 520, y: 60, wires: [['vaout']] });
n('din', { type: 'http in', name: 'GET /varlik/api/durum', url: '/varlik/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 120, wires: [['vadfn']] });
n('dfn', { type: 'function', name: 'durum', func: durumFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }], x: 380, y: 120, wires: [['vaout']] });
n('cin', { type: 'http in', name: 'GET /varlik/api/cihazlar', url: '/varlik/api/cihazlar', method: 'get', upload: false, swaggerDoc: '', x: 170, y: 180, wires: [['vacsl']] });
n('csl', { type: 'change', name: 'sadece liste', rules: [{ t: 'set', p: 'sadeceListe', pt: 'msg', to: 'true', tot: 'bool' }], x: 360, y: 180, wires: [['vatfn']] });
n('ain', { type: 'http in', name: 'POST /varlik/api/ayar', url: '/varlik/api/ayar', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 240, wires: [['vaafn']] });
n('afn', { type: 'function', name: 'ayar kaydet', func: ayarFn, outputs: 2, libs: [{ var: 'fs', module: 'fs' }], x: 380, y: 240, wires: [['vaout'], ['vatfn']] });
n('tin', { type: 'inject', name: '3 dk', props: [], repeat: '180', crontab: '', once: true, onceDelay: '90', topic: '', x: 140, y: 310, wires: [['vatfn']] });
n('tfn', { type: 'function', name: 'varlık kontrol', func: tickFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }, { var: 'crypto', module: 'crypto' }], x: 380, y: 310, wires: [['vaout']] });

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
