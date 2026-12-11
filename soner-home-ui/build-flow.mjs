// SONER SMART HOME (yeni arayüz) Node-RED sekmesi: /sh sayfası + /sh/js/* modülleri. Cihaz verisi mevcut /panel/api/* (YALNIZ GET).
// Kullanım: node build-flow.mjs → flow.json
//   İlk kurulum: POST /flow (yeni sekme) · Güncelleme: PUT /flow/<Z> · Geri alma: DELETE /flow/<Z>  (yalnız bu sekme)
//   Başlık: x-otomasyon-token (xiaomi-kopru\gizli\nodered-otomasyon-token.txt)
import fs from 'node:fs';
const oku = f => fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8');
export const Z = 'sh9a1b2c3d4e5f607';
const n = (id, o) => ({ id: 'shw' + id, z: Z, ...o });

// Dağıtım için index.html uyarlaması: yerel sunucu uçları → tarayıcı tarafı istemci.js
let html = oku('index.html');
const degis = (a, b) => { if (html.split(a).length !== 2) throw new Error('index.html içinde tam 1 kez yok: ' + a); html = html.replace(a, () => b); };
degis("const r = await fetch('/api/ozet', { cache: 'no-store' }); const v = await r.json();", "const v = await (await import('/sh/js/istemci.js')).ozet();");
degis("const j = await (await fetch('/api/soru?q=' + encodeURIComponent(q))).json();", "const j = await (await import('/sh/js/istemci.js')).soru(q);");
degis("plan = await (await fetch('/api/plan', { cache: 'no-store' })).json();", "plan = await (await fetch('/sh/plan.json', { cache: 'no-store' })).json();");
degis("await import('/ev3d-cift.js')", "await import('/sh/js/ev3d-cift.js')");
fs.writeFileSync(new URL('./index.dagitim.html', import.meta.url), html);

const J = 'text/javascript; charset=utf-8';
const dosyalar = [
  ['html', '/sh', 'index.dagitim.html', 'text/html; charset=utf-8', html],
  ['pln', '/sh/plan.json', 'plan.json', 'application/json; charset=utf-8'],
  ['ist', '/sh/js/istemci.js', 'istemci.js', J],
  ['oda', '/sh/js/oda.mjs', 'oda.mjs', J],
  ['sor', '/sh/js/soru.mjs', 'soru.mjs', J],
  ['ozt', '/sh/js/ozet.mjs', 'ozet.mjs', J],
  ['e3c', '/sh/js/ev3d-cift.js', 'ev3d-cift.js', J],
  ['e3k', '/sh/js/ev3d-cekirdek.js', 'ev3d-cekirdek.js', J],
  ['ibg', '/sh/js/ihost-baglanti.js', '../soner-smart-home-web/ihost-baglanti.js', J], // orijinal, değiştirilmeden sunulur
];
const nodes = [{ id: Z, type: 'tab', label: 'SONER SMART HOME · YENİ ARAYÜZ', disabled: false, info: 'Salt okunur premium arayüz (/sh). Yalnız GET. Kaynak: soner-home-ui\\build-flow.mjs' }];
let y = 60;
for (const [k, url, dosya, tur, icerik] of dosyalar) {
  nodes.push(
    n(k + 'in', { type: 'http in', name: 'GET ' + url, url, method: 'get', upload: false, swaggerDoc: '', x: 170, y, wires: [['shw' + k + 'tp']] }),
    n(k + 'tp', { type: 'template', name: dosya.split('/').pop(), field: 'payload', fieldType: 'msg', format: 'text', syntax: 'plain', template: icerik ?? oku(dosya), output: 'str', x: 420, y, wires: [['shw' + k + 'hd']] }),
    n(k + 'hd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: JSON.stringify({ 'content-type': tur, 'cache-control': 'no-cache' }), tot: 'json' }], x: 640, y, wires: [['shwout']] }),
  );
  y += 60;
}
nodes.push(n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 860, y: 90, wires: [] }));
if (import.meta.url === new URL(process.argv[1], 'file:///').href || process.argv[1]?.endsWith('build-flow.mjs')) {
  fs.writeFileSync(new URL('./flow.json', import.meta.url), JSON.stringify(nodes));
  console.log('flow.json:', nodes.length, 'düğüm,', (fs.statSync(new URL('./flow.json', import.meta.url)).size / 1024).toFixed(0), 'KB');
}
