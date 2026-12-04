// iHost Bakım — her Pazar 04:00 (İstanbul) iHost'u yeniden başlatır.
// iHost Open API: POST /open-api/v2/rest/hardware/reboot (404 ise v1), Ev Paneli token'ı (/data/ev-paneli-token.txt).
// Durum: GET /bakim/api/durum  · Kayıt: /data/bakim/son.json (çift yeniden başlatmayı önler)
// Kullanım: node build-flow.mjs [yukle]  · ilk kez POST /flow, sonra PUT /flow/<TAB> (id tab-id.txt)
// Geri alma: DELETE /flow/<TAB>
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const nodes = [];
const TAB = '860288e4e7467d38'; // Node-RED'in verdiği sekme id'si
const n = (id, o) => { const x = Object.assign({ id: 'bakim' + id, z: TAB }, o); nodes.push(x); return x; };
const LIBS = [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }];
const COMMON = String.raw`
const DIR = '/data/bakim', DOSYA = DIR + '/son.json';
function istek(yol, tok) { return new Promise((ok, red) => { const q = http.request({ host: '192.168.1.112', port: 80, path: yol, method: 'POST', timeout: 10000, headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', 'Content-Length': 2 } }, (r) => { let g = ''; r.on('data', (d) => g += d); r.on('end', () => ok({ status: r.statusCode, govde: g })); }); q.on('timeout', () => q.destroy(new Error('zaman aşımı'))); q.on('error', red); q.end('{}'); }); }
function oku() { try { return JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch (e) { return {}; } }
function yaz(o) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(DOSYA, JSON.stringify(o, null, 1)); }
function ist() { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { gun: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].indexOf(p.weekday), dk: Number(p.hour) * 60 + Number(p.minute), tarih: p.year + '-' + p.month + '-' + p.day }; }
`;
n('0000001', { type: 'tab', label: 'iHost Bakım', disabled: false, info: 'Her Pazar 04:00 iHost yeniden başlatma (Open API hardware/reboot). Kaynak ihost-bakim\build-flow.mjs' }).z = undefined;
nodes[0].id = TAB; delete nodes[0].z;
const zam = n('0000002', { type: 'function', name: 'Pazar 04:00 yeniden başlat', libs: LIBS, outputs: 0, x: 420, y: 80, wires: [], func: COMMON + String.raw`
const t = ist();
if (t.gun !== 0 || t.dk < 4 * 60 || t.dk >= 4 * 60 + 5) return null;
const s = oku();
if (s.tarih === t.tarih) return null; // bugün zaten yapıldı (Node-RED yeniden başlasa da)
s.tarih = t.tarih; s.zaman = Date.now(); s.sonuc = 'gönderiliyor'; yaz(s);
const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
let sonuc = '';
for (const v of ['v2', 'v1']) {
  try {
    const r = await istek('/open-api/' + v + '/rest/hardware/reboot', tok);
    sonuc = v + ' ' + r.status + ' ' + r.govde.slice(0, 120);
    if (r.status !== 404) break;
  } catch (e) { sonuc = v + ' hata ' + e.message; break; } // bağlantı koptuysa büyük ihtimalle yeniden başlıyor
}
s.sonuc = sonuc; yaz(s);
node.status({ fill: 'green', shape: 'dot', text: t.tarih + ' ' + sonuc.slice(0, 40) });
return null;` });
n('0000003', { type: 'inject', name: '1 dk', props: [], repeat: '60', crontab: '', once: true, onceDelay: '20', topic: '', x: 150, y: 80, wires: [[zam.id]] });
const res = n('0000004', { type: 'http response', name: 'json', statusCode: '200', headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, x: 640, y: 160, wires: [] });
const dur = n('0000005', { type: 'function', name: 'durum', libs: LIBS, outputs: 1, x: 420, y: 160, wires: [[res.id]], func: COMMON + String.raw`
const t = ist(); const s = oku();
msg.payload = { ok: true, plan: 'Her Pazar 04:00 (İstanbul)', simdi: t, son: s };
return msg;` });
n('0000006', { type: 'http in', name: 'GET /bakim/api/durum', url: '/bakim/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 170, y: 160, wires: [[dur.id]] });
const tab = nodes.shift();
const flow = { id: TAB, label: tab.label, disabled: false, info: tab.info, nodes, configs: [] };
fs.writeFileSync(new URL('./flow.json', here), JSON.stringify(flow, null, 1));
if (process.argv[2] === 'yukle') {
  const H = { 'x-otomasyon-token': fs.readFileSync(TOKP, 'utf8').trim(), 'content-type': 'application/json', 'Node-RED-API-Version': 'v1' };
  const var_ = await fetch(B + '/flow/' + TAB, { headers: H });
  const r = var_.ok ? await fetch(B + '/flow/' + TAB, { method: 'PUT', headers: H, body: JSON.stringify(flow) })
                    : await fetch(B + '/flow', { method: 'POST', headers: H, body: JSON.stringify(flow) });
  console.log(var_.ok ? 'PUT' : 'POST', r.status, await r.text());
}
