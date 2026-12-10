// SONER SMART HOME (web) sekmesi: /ssh sayfası + /ssh/js/* modülleri.
// Cihaz verisi için MEVCUT /panel/api/* kullanılır; bu sekme iHost'a doğrudan bağlanmaz, token tutmaz.
// Kullanım: node build-flow.mjs → flow.json
//   İlk kurulum: POST /flow (yeni sekme) · Güncelleme: PUT /flow/b196e47a88adec23
//   Başlık: x-otomasyon-token (xiaomi-kopru\gizli\nodered-otomasyon-token.txt)
//   Geri alma: DELETE /flow/b196e47a88adec23
import fs from 'node:fs';
const oku = f => fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8');
const Z = 'b196e47a88adec23';
const n = (id, o) => ({ id: 'sshw' + id, z: Z, ...o });

const dosyalar = [
  // [kısa id, url, dosya, içerik türü]
  ['html', '/ssh', 'index.html', 'text/html; charset=utf-8'],
  ['htmc', '/ssh/cast', 'index.html', 'text/html; charset=utf-8'], // iHost Cast kartı: aynı sayfa, sade görünüm
  ['jsib', '/ssh/js/ihost-baglanti.js', 'ihost-baglanti.js', 'text/javascript; charset=utf-8'],
  ['js3d', '/ssh/js/ev3d.js', 'ev3d.js', 'text/javascript; charset=utf-8'],
  ['jsoe', '/ssh/js/oda-esle.js', 'oda-esle.js', 'text/javascript; charset=utf-8'],
  ['jsha', '/ssh/js/hava3d.js', 'hava3d.js', 'text/javascript; charset=utf-8'], // canlı hava (gökyüzü/yağış) katmanı
  ['plno', '/ssh/plan-ornek.json', 'plan-ornek.json', 'application/json; charset=utf-8'],
  ['plev', '/ssh/plan-ev.json', 'plan-ev.json', 'application/json; charset=utf-8'], // süpürge haritasından gerçek ev
];

const nodes = [];
let y = 60;
for (const [k, url, dosya, tur] of dosyalar) {
  nodes.push(
    n(k + 'in', { type: 'http in', name: 'GET ' + url, url, method: 'get', upload: false, swaggerDoc: '', x: 170, y, wires: [['sshw' + k + 'tp']] }),
    n(k + 'tp', { type: 'template', name: dosya, field: 'payload', fieldType: 'msg', format: 'text', syntax: 'plain', template: oku(dosya), output: 'str', x: 420, y, wires: [['sshw' + k + 'hd']] }),
    n(k + 'hd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: JSON.stringify({ 'content-type': tur, 'cache-control': 'no-cache' }), tot: 'json' }], x: 640, y, wires: [['sshwout']] }),
  );
  y += 60;
}
nodes.push(n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 860, y: 90, wires: [] }));

// --- Plan API (Aşama 6): /data/ssh/plan.json — yoksa örnek plan döner.
const PLAN = '/data/ssh/plan.json';
const ORNEK = JSON.stringify(JSON.parse(oku('plan-ev.json'))); // kayıt yoksa gerçek ev planı (süpürge haritasından)
const jsonBas = `msg.headers = {'content-type':'application/json; charset=utf-8','cache-control':'no-store'};`;
y += 40;
nodes.push(
  n('gpin', { type: 'http in', name: 'GET /ssh/api/plan', url: '/ssh/api/plan', method: 'get', upload: false, swaggerDoc: '', x: 170, y, wires: [['sshwgprd']] }),
  n('gprd', { type: 'file in', name: 'plan oku', filename: PLAN, filenameType: 'str', format: 'utf8', chunk: false, sendError: false, encoding: 'utf8', allProps: false, x: 380, y, wires: [['sshwgpok']] }),
  n('gpok', { type: 'function', name: 'kayıtlı plan', outputs: 1, x: 580, y, func:
    `${jsonBas}\ntry { msg.payload = { kaynak: 'kayit', plan: JSON.parse(msg.payload) }; }\ncatch (e) { node.warn('plan.json bozuk: ' + e.message); msg.payload = { kaynak: 'ornek', plan: ${ORNEK} }; }\nreturn msg;`, wires: [['sshwout']] }),
  n('gpct', { type: 'catch', name: 'plan yok', scope: ['sshwgprd'], uncaught: false, x: 380, y: y + 40, wires: [['sshwgpor']] }),
  n('gpor', { type: 'function', name: 'örnek plan', outputs: 1, x: 580, y: y + 40, func: `${jsonBas}\nmsg.statusCode = 200;\nmsg.payload = { kaynak: 'ornek', plan: ${ORNEK} };\nreturn msg;`, wires: [['sshwout']] }),
);
y += 100;

const dogrulaFn = `${jsonBas}
const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '');
if (!/^(::ffff:)?(127\\.0\\.0\\.1|192\\.168\\.1\\.\\d{1,3})$|^::1$/.test(ip)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'Sadece ev ağından kaydedilebilir' }; return [null, msg]; }
const p = msg.payload;
const sayi = v => typeof v === 'number' && isFinite(v) && Math.abs(v) < 1000;
const kisa = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n;
let hata = null; const odaIdleri = new Set();
if (!p || typeof p !== 'object' || p.surum !== 1 || !Array.isArray(p.katlar) || !p.katlar.length || p.katlar.length > 5) hata = 'plan';
else for (const k of p.katlar) {
  if (!kisa(k.id, 32) || !kisa(k.ad, 40) || !Array.isArray(k.odalar) || k.odalar.length > 40) { hata = 'kat'; break; }
  for (const o of k.odalar) {
    if (!kisa(o.id, 32) || !kisa(o.ad, 40) || ![o.x, o.z, o.en, o.boy].every(sayi) || o.en <= 0 || o.boy <= 0 || odaIdleri.has(o.id)) { hata = 'oda ' + (o && o.id); break; }
    odaIdleri.add(o.id);
  }
  if (hata) break;
}
if (!hata) {
  if (!Array.isArray(p.cihazlar) || p.cihazlar.length > 400) hata = 'cihazlar';
  else for (const c of p.cihazlar) {
    if (!c || !kisa(c.seri, 64) || !(c.kanal == null || kisa(c.kanal, 4)) || !(c.oda == null || odaIdleri.has(c.oda))
      || (c.oda != null && !(sayi(c.x) && sayi(c.z))) || (c.h != null && !sayi(c.h))) { hata = 'cihaz ' + (c && c.seri); break; }
  }
}
const metin = hata ? '' : JSON.stringify(p, null, 1);
if (!hata && metin.length > 300000) hata = 'çok büyük';
if (hata) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'Geçersiz plan: ' + hata }; return [null, msg]; }
msg.yeniPlan = metin;
return [msg, null];`;

nodes.push(
  n('ppin', { type: 'http in', name: 'PUT /ssh/api/plan', url: '/ssh/api/plan', method: 'put', upload: false, swaggerDoc: '', x: 170, y, wires: [['sshwppdg']] }),
  n('ppdg', { type: 'function', name: 'doğrula (ev ağı)', outputs: 2, x: 360, y, func: dogrulaFn, wires: [['sshwpprd'], ['sshwout']] }),
  n('pprd', { type: 'file in', name: 'mevcut plan', filename: PLAN, filenameType: 'str', format: 'utf8', chunk: false, sendError: false, encoding: 'utf8', allProps: false, x: 550, y, wires: [['sshwppya']] }),
  n('ppya', { type: 'function', name: 'yedek adı', outputs: 1, x: 720, y, func: `msg.filename = '/data/ssh/yedek/plan-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';\nreturn msg;`, wires: [['sshwppyw']] }),
  n('ppyw', { type: 'file', name: 'yedeği yaz', filename: 'filename', filenameType: 'msg', appendNewline: false, createDir: true, overwriteFile: 'true', encoding: 'utf8', x: 890, y, wires: [['sshwppyn']] }),
  n('ppct', { type: 'catch', name: 'önceki yok', scope: ['sshwpprd'], uncaught: false, x: 550, y: y + 40, wires: [['sshwppyn']] }),
  n('ppyn', { type: 'function', name: 'yeni plan', outputs: 1, x: 720, y: y + 80, func: `msg.payload = msg.yeniPlan;\ndelete msg.filename;\nreturn msg;`, wires: [['sshwppw']] }),
  n('ppw', { type: 'file', name: 'plan yaz', filename: PLAN, filenameType: 'str', appendNewline: false, createDir: true, overwriteFile: 'true', encoding: 'utf8', x: 890, y: y + 80, wires: [['sshwppok']] }),
  n('ppwe', { type: 'catch', name: 'yazma hatası', scope: ['sshwppyw', 'sshwppw'], uncaught: false, x: 890, y: y + 130, wires: [['sshwpphe']] }),
  n('pphe', { type: 'function', name: '500', outputs: 1, x: 1060, y: y + 130, func: `${jsonBas}\nmsg.statusCode = 500;\nmsg.payload = { ok: false, hata: 'Kaydedilemedi' };\nreturn msg;`, wires: [['sshwout']] }),
  n('ppok', { type: 'function', name: 'tamam', outputs: 1, x: 1060, y: y + 80, func: `${jsonBas}\nmsg.statusCode = 200;\nmsg.payload = { ok: true };\nreturn msg;`, wires: [['sshwout']] }),
);

// --- iHost Cast kartı "SONER SMART HOME 3D": açılışta bir kez; aynı adresli kart varsa yenisini açmaz.
const KART_SRC = 'http://192.168.1.112:1880/ssh/cast';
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
const SRC = '${KART_SRC}';
const liste = await cagir('GET');
const kartlar = (liste && liste.data && (liste.data.card_list || liste.data.cards || liste.data)) || [];
const bul = () => (Array.isArray(kartlar) ? kartlar : []).find(k => JSON.stringify(k).includes('/ssh/cast'));
let k = bul();
if (k) { flow.set('kart', { durum: 'zaten var', id: k.id || k.card_id }); return null; }
const r = await cagir('POST', { label: 'SONER SMART HOME 3D',
  web_settings: { default: '2×1', dimensions: [{ size: '2×1', src: SRC }, { size: '1×1', src: SRC }], drawer_component: { src: SRC } },
  cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src: SRC }] } });
flow.set('kart', { durum: r && r.error === 0 ? 'oluşturuldu' : 'hata', id: r && r.data && (r.data.id || r.data.card_id), yanit: JSON.stringify(r).slice(0, 300) });
return null;`;
y += 200;
nodes.push(
  n('kain', { type: 'inject', name: 'bir kez (kapalı: kart 2026-12-09 kaldırıldı)', props: [], repeat: '', crontab: '', once: false, onceDelay: '5', topic: '', x: 170, y, wires: [['sshwkafn']] }),
  n('kafn', { type: 'function', name: 'Cast kartı oluştur', func: kartFn, outputs: 0, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }], x: 400, y, wires: [] }),
  n('kgin', { type: 'http in', name: 'GET /ssh/api/kart', url: '/ssh/api/kart', method: 'get', upload: false, swaggerDoc: '', x: 170, y: y + 40, wires: [['sshwkgfn']] }),
  n('kgfn', { type: 'function', name: 'kart durumu', outputs: 1, x: 400, y: y + 40, func: `${jsonBas}\nmsg.payload = flow.get('kart') || { durum: 'bekliyor' };\nreturn msg;`, wires: [['sshwout']] }),
);

const flow = { id: Z, label: 'SONER SMART HOME', info: 'Web uygulaması (3D ev, cihaz kontrolü). Kaynak: soner-smart-home-web\\\\. Cihazlar /panel/api/* üzerinden.', nodes };
fs.writeFileSync(new URL('./flow.json', import.meta.url), JSON.stringify(flow, null, 1));
console.log('flow.json yazıldı, düğüm:', nodes.length);
