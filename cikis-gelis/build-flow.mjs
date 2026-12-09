// Çıkış / Geliş — tek dokunuşla iki mod. Mevcut senaryolara ve Ev Paneli API'sine yaslanır; yeni cihaz/kural eklemez.
//   GET  /cikisgelis                    telefon + Cast sayfası (sayfa.html; iframe'de ya da ?kart=1 ise sade kart)
//   POST /cikisgelis/api/calistir {mod} mod = cikis | gelis
//   GET  /cikisgelis/api/durum          son çalıştırma {mod, zaman, ok, adimlar}
// ÇIKIŞ: senaryo 1 (Işık Kapat) + senaryo 3 (Kamera Aç) + 60 sn sonra Xiaomi alarm kurulur.
// GELİŞ: senaryo 2 (Kamera Kapat) + bekleyen alarmı iptal + alarmı kapat + 17:00–07:00 arası HOL ışığı.
// Kombiye, perdeye, süpürgeye DOKUNMAZ.
// Kullanım: node build-flow.mjs [yukle]  · ilk kez POST /flow (Node-RED sekme id'sini verir → tab-id.txt), sonra PUT /flow/<id>
// Geri alma: DELETE /flow/<id>
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const IDP = new URL('./tab-id.txt', here);
let TAB = fs.existsSync(IDP) ? fs.readFileSync(IDP, 'utf8').trim() : 'cikisgelis0tab001';
const nodes = [];
const n = (id, o) => { const x = Object.assign({ id: 'cg' + id, z: TAB }, o); nodes.push(x); return x; };
const HOL = '6d8f39cc-4781-4a65-9e06-6364e66a2428'; // 💡 HOL
const ALARM = '2f11983a-e1fc-464f-872c-5df9aca213a2'; // 🆘 ALARM KUR ! (Xiaomi alarm: açık = kuruldu)
const ALARM_GECIKME = 60; // sn: çıkarken evde hareket/pencere sireni çaldırmasın
const sayfa = fs.readFileSync(new URL('./sayfa.html', here), 'utf8');

const calistirFn = String.raw`
const DIR = '/data/cikisgelis', DOSYA = DIR + '/son.json';
const json = (method, yol, govde) => new Promise((ok, red) => {
  const s = govde ? JSON.stringify(govde) : null;
  const r = http.request({ hostname: '127.0.0.1', port: 1880, path: yol, method, timeout: 20000,
    headers: s ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) } : {} },
    res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ ham: b.slice(0, 80) }); } }); });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); if (s) r.write(s); r.end();
});
const saat = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', hourCycle: 'h23' }).format(new Date()));
const mod = msg.payload && msg.payload.mod;
const adimlar = [];
const sahne = async (sid, ad) => { try { const r = await json('POST', '/tema/api/sahne/' + sid); adimlar.push({ ad, ok: !!r.ok }); } catch (e) { adimlar.push({ ad, ok: false, hata: e.message }); } };
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
if (mod === 'cikis') {
  await sahne(1, 'Işıklar kapandı');
  await sahne(3, 'Kameralar açıldı');
  // Alarm: evden çıkmak için ${ALARM_GECIKME} sn bekler (hareket sensörleri sireni çaldırmasın); Geldim basılırsa iptal olur.
  const eski = context.get('alarmT'); if (eski) clearTimeout(eski);
  const t = setTimeout(async () => {
    context.set('alarmT', null);
    let ok = false;
    try { const r = await json('PUT', '/panel/api/devices/${ALARM}', { state: { power: { powerState: 'on' } } }); ok = r.error === 0; } catch (e) {}
    try { const k = JSON.parse(fs.readFileSync(DOSYA, 'utf8')); k.alarm = { zaman: Date.now(), kuruldu: ok }; fs.writeFileSync(DOSYA, JSON.stringify(k)); } catch (e) {}
    node.status({ fill: ok ? 'green' : 'red', shape: 'dot', text: 'alarm ' + (ok ? 'kuruldu' : 'KURULAMADI') });
  }, ${ALARM_GECIKME} * 1000);
  context.set('alarmT', t);
  adimlar.push({ ad: 'Alarm ${ALARM_GECIKME} sn sonra kurulacak', ok: true });
} else if (mod === 'gelis') {
  await sahne(2, 'Kameralar kapandı');
  // Alarm: bekleyen kurulumu iptal et ve alarmı kapat (eve girince siren çalmasın).
  const bek = context.get('alarmT'); if (bek) { clearTimeout(bek); context.set('alarmT', null); adimlar.push({ ad: 'Bekleyen alarm iptal edildi', ok: true }); }
  try { const r = await json('PUT', '/panel/api/devices/${ALARM}', { state: { power: { powerState: 'off' } } }); adimlar.push({ ad: 'Alarm kapandı', ok: r.error === 0 }); }
  catch (e) { adimlar.push({ ad: 'Alarm kapandı', ok: false, hata: e.message }); }
  if (saat >= 17 || saat < 7) {
    try { const r = await json('PUT', '/panel/api/devices/${HOL}', { state: { power: { powerState: 'on' } } }); adimlar.push({ ad: 'Hol ışığı açıldı', ok: r.error === 0 }); }
    catch (e) { adimlar.push({ ad: 'Hol ışığı açıldı', ok: false, hata: e.message }); }
  }
} else { msg.statusCode = 400; msg.payload = { ok: false, hata: 'mod yok' }; return msg; }
const ok = adimlar.every(a => a.ok);
const kayit = { mod, zaman: Date.now(), ok, adimlar };
try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(DOSYA, JSON.stringify(kayit)); } catch (e) {}
node.status({ fill: ok ? 'green' : 'red', shape: 'dot', text: mod + ' ' + (ok ? 'tamam' : 'hatalı') });
msg.statusCode = 200; msg.payload = kayit;
return msg;`.replace('${HOL}', HOL);

const durumFn = String.raw`
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
try { msg.payload = JSON.parse(fs.readFileSync('/data/cikisgelis/son.json', 'utf8')); } catch (e) { msg.payload = {}; }
return msg;`;

n('tab', { type: 'tab', label: 'Çıkış Geliş', disabled: false, info: 'Çıkış/Geliş tuşları. Kaynak cikis-gelis\\build-flow.mjs' });
nodes[0].id = TAB; delete nodes[0].z;
n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 760, y: 140, wires: [] });
n('pin', { type: 'http in', name: 'GET /cikisgelis', url: '/cikisgelis', method: 'get', upload: false, swaggerDoc: '', x: 150, y: 60, wires: [['cgptp']] });
n('ptp', { type: 'template', name: 'sayfa.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: sayfa, output: 'str', x: 350, y: 60, wires: [['cgphd']] });
n('phd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 540, y: 60, wires: [['cgout']] });
n('cin', { type: 'http in', name: 'POST /cikisgelis/api/calistir', url: '/cikisgelis/api/calistir', method: 'post', upload: false, swaggerDoc: '', x: 170, y: 140, wires: [['cgcfn']] });
n('cfn', { type: 'function', name: 'çıkış/geliş çalıştır', func: calistirFn, outputs: 1, libs: [{ var: 'http', module: 'http' }, { var: 'fs', module: 'fs' }], x: 420, y: 140, wires: [['cgout']] });
n('din', { type: 'http in', name: 'GET /cikisgelis/api/durum', url: '/cikisgelis/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 170, y: 200, wires: [['cgdfn']] });
n('dfn', { type: 'function', name: 'son durum', func: durumFn, outputs: 1, libs: [{ var: 'fs', module: 'fs' }], x: 420, y: 200, wires: [['cgout']] });

// iHost UI kartı (Cast için): aynı adresli kart varsa yenisini açmaz. İnject yalnız elle tetiklenir (once:false);
// kartı yeniden kurmak gerekirse Node-RED'de "kart oluştur" inject'ine tıkla.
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
const SRC = 'http://192.168.1.112:1880/cikisgelis?kart=1';
const liste = await cagir('GET');
const kartlar = (liste && liste.data && (liste.data.card_list || liste.data.cards || liste.data)) || [];
const k = (Array.isArray(kartlar) ? kartlar : []).find(x => JSON.stringify(x).includes('/cikisgelis?kart=1'));
if (k) { flow.set('kart', { durum: 'zaten var', id: k.id || k.card_id }); return null; }
const r = await cagir('POST', { label: 'ÇIKIŞ / GELİŞ',
  web_settings: { default: '2×1', dimensions: [{ size: '2×1', src: SRC }, { size: '1×1', src: SRC }], drawer_component: { src: SRC } },
  cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src: SRC }] } });
flow.set('kart', { durum: r && r.error === 0 ? 'oluşturuldu' : 'hata', id: r && r.data && (r.data.id || r.data.card_id), yanit: JSON.stringify(r).slice(0, 200) });
return null;`;
n('kin', { type: 'inject', name: 'kart oluştur', props: [], repeat: '', crontab: '', once: true, onceDelay: '3', topic: '', x: 150, y: 280, wires: [['cgkfn']] });
n('kfn', { type: 'function', name: 'Cast kartını oluştur', func: kartFn, outputs: 0, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }], x: 380, y: 280, wires: [] });
n('kgi', { type: 'http in', name: 'GET /cikisgelis/api/kart', url: '/cikisgelis/api/kart', method: 'get', upload: false, swaggerDoc: '', x: 170, y: 330, wires: [['cgkgf']] });
n('kgf', { type: 'function', name: 'kart durumu', outputs: 1, x: 380, y: 330, func: `msg.headers = {'content-type':'application/json','cache-control':'no-store'};\nmsg.payload = flow.get('kart') || { durum: 'bekliyor' };\nreturn msg;`, wires: [['cgout']] });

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
