// Evim — telefon için tek giriş sayfası: mevcut tüm sayfa/kartlara büyük kutular + küçük durum özeti. Yeni cihaz/kural/API eklemez.
//   GET /evim            ana sayfa (sayfa.html) · iPhone: Safari → Paylaş → Ana Ekrana Ekle ("Evim")
//   GET /evim/ikon.png   ana ekran simgesi (180 px)
// Özet: /panel/api/termostat (oda sıcaklığı, hedef, kombi) ve /cikisgelis/api/durum (son çıkış/geliş), ikisi de salt okunur.
// Kurulu olmayan (404) sayfaların kutusu soluk görünür. Kullanım: node build-flow.mjs [yukle] · ilk kez POST /flow (id → tab-id.txt), sonra PUT /flow/<id>
// Geri alma: DELETE /flow/<id>
import fs from 'node:fs';
const here = new URL('.', import.meta.url);
const TOKP = new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', here);
const B = 'http://192.168.1.112:1880';
const IDP = new URL('./tab-id.txt', here);
let TAB = fs.existsSync(IDP) ? fs.readFileSync(IDP, 'utf8').trim() : 'evim0tab00000001';
const nodes = [];
const n = (id, o) => { const x = Object.assign({ id: 'ev' + id, z: TAB }, o); nodes.push(x); return x; };
n('tab', { type: 'tab', label: 'Evim', disabled: false, info: 'Telefon için tek giriş sayfası. Kaynak evim\\build-flow.mjs' });
nodes[0].id = TAB; delete nodes[0].z;
n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 760, y: 80, wires: [] });
n('pin', { type: 'http in', name: 'GET /evim', url: '/evim', method: 'get', upload: false, swaggerDoc: '', x: 140, y: 60, wires: [['evptp']] });
n('ptp', { type: 'template', name: 'sayfa.html', field: 'payload', fieldType: 'msg', format: 'text', syntax: 'plain', template: fs.readFileSync(new URL('./sayfa.html', here), 'utf8'), output: 'str', x: 330, y: 60, wires: [['evphd']] });
n('phd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 520, y: 60, wires: [['evout']] });
n('iin', { type: 'http in', name: 'GET /evim/ikon.png', url: '/evim/ikon.png', method: 'get', upload: false, swaggerDoc: '', x: 150, y: 120, wires: [['evifn']] });
n('ifn', { type: 'function', name: 'simge png', outputs: 1, x: 340, y: 120, wires: [['evihd']], func: 'msg.payload = Buffer.from(' + JSON.stringify(fs.readFileSync(new URL('./ikon.png', here)).toString('base64')) + ", 'base64');\nreturn msg;" });
n('ihd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"image/png","cache-control":"max-age=86400"}', tot: 'json' }], x: 520, y: 120, wires: [['evout']] });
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
