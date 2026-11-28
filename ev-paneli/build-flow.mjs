// Ev Paneli — Node-RED akışını üretir (flow.json).
// Akış yalnızca kendi sekmesini içerir; iHost'a sadece Open API üzerinden erişir.
// Kullanım: node build-flow.mjs   → flow.json
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, 'panel.html'), 'utf8');

const IHOST = 'http://192.168.1.112/open-api/v2/rest';
const TOKEN_FILE = '/data/ev-paneli-token.txt';
const TAB = 'evpanel0tab00001';
let n = 0;
const id = () => 'evp' + String(++n).padStart(13, '0');
const nodes = [{ id: TAB, type: 'tab', label: 'Ev Paneli', disabled: false, info: 'Tablet paneli. Sadece iHost Open API kullanır; cihaz/otomasyon ayarlarına dokunmaz.' }];
let y = 40;
const add = (o) => { o.id ??= id(); o.z = TAB; o.y ??= y; nodes.push(o); return o.id; };
const row = () => (y += 80);

// --- 1) Panel sayfası: GET /panel
{
  const res = add({ type: 'http response', name: 'html', statusCode: '', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 620, wires: [] });
  const tpl = add({ type: 'template', name: 'panel.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: html, output: 'str', x: 400, wires: [[res]] });
  add({ type: 'http in', name: 'GET /panel', url: '/panel', method: 'get', upload: false, swaggerDoc: '', x: 160, wires: [[tpl]] });
  row();
  // Kompakt görünüm aynı sayfa; yol /panel/mini olunca küçük kutu düzeni açılır
  add({ type: 'http in', name: 'GET /panel/mini', url: '/panel/mini', method: 'get', upload: false, swaggerDoc: '', x: 160, wires: [[tpl]] });
  row();
}

// --- 1a) Ayrıntılı hava durumu kutusu (eWeLink CAST Custom text için): GET /panel/hava
{
  const hava = readFileSync(join(here, 'hava.html'), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 620, wires: [] });
  const tpl = add({ type: 'template', name: 'hava.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: hava, output: 'str', x: 400, wires: [[res]] });
  add({ type: 'http in', name: 'GET /panel/hava', url: '/panel/hava', method: 'get', upload: false, swaggerDoc: '', x: 160, wires: [[tpl]] });
  row();
}

// --- 1a2) Saat + takvim kutusu: GET /panel/saat
{
  const saat = readFileSync(join(here, 'saat.html'), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 620, wires: [] });
  const tpl = add({ type: 'template', name: 'saat.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: saat, output: 'str', x: 400, wires: [[res]] });
  add({ type: 'http in', name: 'GET /panel/saat', url: '/panel/saat', method: 'get', upload: false, swaggerDoc: '', x: 160, wires: [[tpl]] });
  row();
}

// --- 1b) Cast panoları için koyu arka plan görseli: GET /panel/bg.svg
{
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1200" viewBox="0 0 1920 1200"><defs><radialGradient id="a" cx="85%" cy="-5%" r="70%"><stop offset="0" stop-color="#ffb547" stop-opacity=".16"/><stop offset="1" stop-color="#ffb547" stop-opacity="0"/></radialGradient><radialGradient id="b" cx="0%" cy="105%" r="60%"><stop offset="0" stop-color="#7cc4ff" stop-opacity=".12"/><stop offset="1" stop-color="#7cc4ff" stop-opacity="0"/></radialGradient></defs><rect width="1920" height="1200" fill="#0d1014"/><rect width="1920" height="1200" fill="url(#a)"/><rect width="1920" height="1200" fill="url(#b)"/></svg>`;
  const res = add({ type: 'http response', name: 'svg', statusCode: '', headers: { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=86400' }, x: 620, wires: [] });
  const tpl = add({ type: 'template', name: 'bg.svg', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: svg, output: 'str', x: 400, wires: [[res]] });
  add({ type: 'http in', name: 'GET /panel/bg.svg', url: '/panel/bg.svg', method: 'get', upload: false, swaggerDoc: '', x: 160, wires: [[tpl]] });
  row();
  // Aynı görselin JPG hâli (iHost Cast SVG arka planı göstermiyor)
  const jpg = readFileSync(join(here, 'bg.jpg')).toString('base64');
  const resJ = add({ type: 'http response', name: 'jpg', statusCode: '', headers: { 'content-type': 'image/jpeg', 'cache-control': 'max-age=86400' }, x: 620, wires: [] });
  const fn = add({ type: 'function', name: 'bg.jpg', func: `msg.payload = Buffer.from(${JSON.stringify(jpg)}, 'base64');\nreturn msg;`, outputs: 1, x: 400, wires: [[resJ]] });
  add({ type: 'http in', name: 'GET /panel/bg.jpg', url: '/panel/bg.jpg', method: 'get', upload: false, swaggerDoc: '', x: 160, wires: [[fn]] });
  row();
}

// --- 1c) iPhone ana ekran simgesi (2026-11-25): GET /panel/ikon.png (panel.html'de apple-touch-icon)
// Canlıda düğüm kimlikleri evpikon000000001..3 (PUT /flow ile eklendi).
{
  const png = readFileSync(join(here, 'ikon.png')).toString('base64');
  const resP = add({ type: 'http response', name: 'png', statusCode: '', headers: { 'content-type': 'image/png', 'cache-control': 'max-age=86400' }, x: 620, wires: [] });
  const fnP = add({ type: 'function', name: 'ikon.png', func: `msg.payload = Buffer.from(${JSON.stringify(png)}, 'base64');\nreturn msg;`, outputs: 1, x: 400, wires: [[resP]] });
  add({ type: 'http in', name: 'GET /panel/ikon.png', url: '/panel/ikon.png', method: 'get', upload: false, swaggerDoc: '', x: 160, wires: [[fnP]] });
  row();
}

// Ortak: JSON yanıt düğümü
const jsonRes = (x = 1100) => add({ type: 'http response', name: 'json', statusCode: '', headers: {}, x, wires: [] });

// Ortak: token okuma hatası → 401
const noTokenFn = `msg.statusCode = 401;\nmsg.headers = {'content-type':'application/json','cache-control':'no-store'};\nmsg.payload = {error:'no_token'};\nreturn msg;`;

// Ortak: iHost yanıtını temizle (iHost başlıklarını ve token'ı istemciye geri göndermez)
const cleanFn = `const ok = msg.statusCode >= 200 && msg.statusCode < 300;\nconst body = (typeof msg.payload === 'object' && msg.payload) ? msg.payload : {error:-1, message:String(msg.payload||'')};\nmsg.headers = {'content-type':'application/json','cache-control':'no-store'};\nif (body.error === 401) msg.statusCode = 401;\nelse msg.statusCode = ok ? 200 : 502;\nmsg.payload = body;\nreturn msg;`;

// --- 2) Cihaz listesi: GET /panel/api/devices
{
  const res = jsonRes();
  // Cihaz listesini süz: yalnızca pano için gerekli alanlar (tags.deviceInfo gibi anahtarlar tarayıcıya gitmez)
  const slimFn = cleanFn.replace('msg.payload = body;', `if (body.error === 0 && body.data && Array.isArray(body.data.device_list)) {\n  body.data = { device_list: body.data.device_list.map(d => ({\n    serial_number: d.serial_number, name: d.name, display_category: d.display_category, online: d.online,\n    capabilities: (d.capabilities||[]).map(c => ({capability: c.capability, name: c.name})),\n    state: d.state || {}, toggle_names: (d.tags && d.tags.toggle) || null\n  })) };\n}\nmsg.payload = body;`);
  const clean = add({ type: 'function', name: 'süz', func: slimFn, outputs: 1, x: 940, wires: [[res]] });
  const req = add({ type: 'http request', name: 'iHost GET devices', method: 'use', ret: 'obj', paytoqs: 'ignore', url: '', tls: '', persist: false, proxy: '', insecureHTTPParser: false, authType: '', senderr: false, headers: [], x: 760, wires: [[clean]] });
  const auth = add({ type: 'function', name: 'yetki ekle', func: `msg.method='GET';\nmsg.url='${IHOST}/devices';\nmsg.headers={Authorization:'Bearer '+String(msg.payload).trim()};\ndelete msg.payload;\nreturn msg;`, outputs: 1, x: 580, wires: [[req]] });
  const rf = add({ type: 'file in', name: 'token oku', filename: TOKEN_FILE, filenameType: 'str', format: 'utf8', chunk: false, sendError: false, encoding: 'utf8', allProps: false, x: 400, wires: [[auth]] });
  add({ type: 'http in', name: 'GET /panel/api/devices', url: '/panel/api/devices', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[rf]] });
  row();
  const res2 = jsonRes(620);
  const nt = add({ type: 'function', name: '401', func: noTokenFn, outputs: 1, x: 420, wires: [[res2]] });
  add({ type: 'catch', name: 'token yok', scope: [rf], uncaught: false, x: 170, wires: [[nt]] });
  row();
}

// --- 3) Cihaz komutu: PUT /panel/api/devices/:id  (yalnızca durum değişikliği; izinli yetenekler)
{
  const res = jsonRes();
  const clean = add({ type: 'function', name: 'temizle', func: cleanFn, outputs: 1, x: 1100 - 160, wires: [[res]] });
  const req = add({ type: 'http request', name: 'iHost PUT device', method: 'use', ret: 'obj', paytoqs: 'ignore', url: '', tls: '', persist: false, proxy: '', insecureHTTPParser: false, authType: '', senderr: false, headers: [], x: 760, wires: [[clean]] });
  const auth = add({ type: 'function', name: 'yetki ekle', func: `msg.method='PUT';\nmsg.url='${IHOST}/devices/'+encodeURIComponent(msg.devId);\nmsg.headers={Authorization:'Bearer '+String(msg.payload).trim(),'Content-Type':'application/json'};\nmsg.payload=JSON.stringify(msg.cmd);\nreturn msg;`, outputs: 1, x: 580, wires: [[req]] });
  const rf = add({ type: 'file in', name: 'token oku', filename: TOKEN_FILE, filenameType: 'str', format: 'utf8', chunk: false, sendError: false, encoding: 'utf8', allProps: false, x: 400, wires: [[auth]] });
  const bad = jsonRes(400);
  const validate = add({
    type: 'function', name: 'doğrula', outputs: 2, x: 240, y: y + 40,
    func: `// Yalnızca durum anahtarlarına izin ver\nconst ALLOWED = ['power','toggle','brightness','percentage','motor-control','color-temperature','color-rgb','mode'];\nconst id = msg.req.params.id;\nconst body = msg.payload;\nconst st = body && typeof body === 'object' ? body.state : null;\nif (!/^[A-Za-z0-9_\\-.]{1,64}$/.test(id||'') || !st || typeof st !== 'object' || !Object.keys(st).length || Object.keys(st).some(k => !ALLOWED.includes(k))) {\n  msg.statusCode = 400;\n  msg.headers = {'content-type':'application/json'};\n  msg.payload = {error:'bad_request'};\n  return [null, msg];\n}\nmsg.devId = id;\nmsg.cmd = {state: st};\nreturn [msg, null];`,
    wires: [[rf], [bad]],
  });
  add({ type: 'http in', name: 'PUT /panel/api/devices/:id', url: '/panel/api/devices/:id', method: 'put', upload: false, swaggerDoc: '', x: 120, wires: [[validate]] });
  row(); row();
  const res2 = jsonRes(620);
  const nt = add({ type: 'function', name: '401', func: noTokenFn, outputs: 1, x: 420, wires: [[res2]] });
  add({ type: 'catch', name: 'token yok', scope: [rf], uncaught: false, x: 170, wires: [[nt]] });
  row();
}

// --- 4) iHost'a bağlan: GET /panel/api/connect → access_token iste; onaylanınca dosyaya yaz
{
  const resOk = jsonRes(1100);
  const okMsg = add({ type: 'function', name: 'bağlandı', func: `msg.headers={'content-type':'application/json','cache-control':'no-store'};\nmsg.statusCode=200;\nmsg.payload={ok:true};\nreturn msg;`, outputs: 1, x: 940, wires: [[resOk]] });
  const wf = add({ type: 'file', name: 'token yaz', filename: TOKEN_FILE, filenameType: 'str', appendNewline: false, createDir: false, overwriteFile: 'true', encoding: 'utf8', x: 760, wires: [[okMsg]] });
  const resWait = jsonRes(760);
  const check = add({
    type: 'function', name: 'onay?', outputs: 2, x: 580,
    func: `const b = msg.payload || {};\nif (b.error === 0 && b.data && b.data.token) { msg.payload = b.data.token; return [msg, null]; }\nmsg.headers={'content-type':'application/json','cache-control':'no-store'};\nmsg.statusCode=200;\nmsg.payload={ok:false, error:b.error, message:b.message};\nreturn [null, msg];`,
    wires: [[wf], [resWait]],
  });
  const req = add({ type: 'http request', name: 'access_token', method: 'GET', ret: 'obj', paytoqs: 'ignore', url: `${IHOST}/bridge/access_token?app_name=Ev%20Paneli`, tls: '', persist: false, proxy: '', insecureHTTPParser: false, authType: '', senderr: false, headers: [], x: 400, wires: [[check]] });
  add({ type: 'http in', name: 'GET /panel/api/connect', url: '/panel/api/connect', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[req]] });
  row();
}

// --- 5) iHost Cast özel kartları (UI card) — yalnızca listeleme; oluşturma isteğe bağlı (EVPANEL_CARD_CREATE=1)
{
  const IHOST_V1 = 'http://192.168.1.112/open-api/v1/rest';
  const mk = (url, method, bodyExpr) => {
    const res = jsonRes();
    const clean = add({ type: 'function', name: 'temizle', func: cleanFn, outputs: 1, x: 940, wires: [[res]] });
    const req = add({ type: 'http request', name: 'iHost ui/cards', method: 'use', ret: 'obj', paytoqs: 'ignore', url: '', tls: '', persist: false, proxy: '', insecureHTTPParser: false, authType: '', senderr: false, headers: [], x: 760, wires: [[clean]] });
    const auth = add({ type: 'function', name: 'yetki ekle', func: `msg.method='${method}';\nmsg.url='${IHOST_V1}/ui/cards';\nmsg.headers={Authorization:'Bearer '+String(msg.payload).trim(),'Content-Type':'application/json'};\n${bodyExpr ? `msg.payload=JSON.stringify(${bodyExpr});` : 'delete msg.payload;'}\nreturn msg;`, outputs: 1, x: 580, wires: [[req]] });
    const rf = add({ type: 'file in', name: 'token oku', filename: TOKEN_FILE, filenameType: 'str', format: 'utf8', chunk: false, sendError: false, encoding: 'utf8', allProps: false, x: 400, wires: [[auth]] });
    add({ type: 'http in', name: `${method} ${url}`, url, method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[rf]] });
    row();
    const res2 = jsonRes(620);
    const nt = add({ type: 'function', name: '401', func: noTokenFn, outputs: 1, x: 420, wires: [[res2]] });
    add({ type: 'catch', name: 'token yok', scope: [rf], uncaught: false, x: 170, wires: [[nt]] });
    row();
  };
  mk('/panel/api/uicards', 'GET', null);
  if (process.env.EVPANEL_CARD_CREATE === '1') {
    const src = process.env.EVPANEL_CARD_SRC || 'http://192.168.1.112:1880/panel/hava';
    const card = { label: process.env.EVPANEL_CARD_LABEL || 'Hava Detay', web_settings: { default: '2×1', dimensions: [{ size: '2×1', src }, { size: '1×1', src }], drawer_component: { src } }, cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src }] } };
    mk('/panel/api/uicards/create-hava', 'POST', JSON.stringify(card));
  }
}

// --- 6) Cosa termostat kartı (2026-11-25): GET /panel/termostat + Cosa köprüsüne vekil (Homebridge, 127.0.0.1:8765)
{
  const T = (k) => 'evpterm' + String(k).padStart(9, '0');
  const KOPRU = 'http://127.0.0.1:8765';
  const page = readFileSync(join(here, 'termostat.html'), 'utf8');
  const hdr = { 'content-type': 'application/json', 'cache-control': 'no-store' };
  const nodesT = [
    { id: T(1), type: 'http in', name: 'GET /panel/termostat', url: '/panel/termostat', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[T(2)]] },
    { id: T(2), type: 'template', name: 'termostat.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: page, output: 'str', x: 400, wires: [[T(3)]] },
    { id: T(3), type: 'http response', name: 'html', statusCode: '', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 620, wires: [] },
    { id: T(4), type: 'http in', name: 'GET /panel/api/termostat', url: '/panel/api/termostat', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[T(5)]] },
    { id: T(5), type: 'function', name: 'köprüye sor', func: `msg.method='GET';\nmsg.url='${KOPRU}/termostat';\ndelete msg.payload;\nreturn msg;`, outputs: 1, x: 400, wires: [[T(6)]] },
    { id: T(6), type: 'http request', name: 'Cosa köprüsü', method: 'use', ret: 'obj', paytoqs: 'ignore', url: '', tls: '', persist: false, proxy: '', insecureHTTPParser: false, authType: '', senderr: false, headers: [], x: 620, wires: [[T(7)]] },
    { id: T(7), type: 'function', name: 'cevap', func: `const ok = typeof msg.payload === 'object' && msg.payload;\nmsg.statusCode = ok ? (msg.statusCode || 200) : 502;\nif (!ok) msg.payload = {ok:false, hata:'köprüye ulaşılamadı'};\nmsg.headers = ${JSON.stringify(hdr)};\nreturn msg;`, outputs: 1, x: 840, wires: [[T(8)]] },
    { id: T(8), type: 'http response', name: 'json', statusCode: '', headers: {}, x: 1040, wires: [] },
    { id: T(9), type: 'http in', name: 'POST /panel/api/termostat/hedef', url: '/panel/api/termostat/hedef', method: 'post', upload: false, swaggerDoc: '', x: 190, wires: [[T(10)]] },
    { id: T(10), type: 'function', name: 'doğrula', outputs: 2, x: 400, wires: [[T(6)], [T(8)]],
      func: `const v = Number(msg.payload && msg.payload.hedef);\nif (!Number.isFinite(v) || v < 5 || v > 32) { msg.statusCode = 400; msg.headers = ${JSON.stringify(hdr)}; msg.payload = {ok:false, hata:'derece 5-32 arası olmalı'}; return [null, msg]; }\nmsg.method = 'POST';\nmsg.url = '${KOPRU}/termostat/hedef';\nmsg.headers = {'Content-Type':'application/json'};\nmsg.payload = JSON.stringify({hedef: Math.round(v*10)/10});\nreturn [msg, null];` },
    // AÇ/KAPA (2026-11-25): POST /panel/api/termostat/guc {acik:true|false} → iHost'taki "🔥 Cosa Isıtma Modu" anahtarı
    // (iHost → Cosa köprüsü webhook → setMode: açık = Ev, kapalı = donma koruma). Köprü koduna dokunulmadı.
    { id: T(11), type: 'http in', name: 'POST /panel/api/termostat/guc', url: '/panel/api/termostat/guc', method: 'post', upload: false, swaggerDoc: '', x: 190, wires: [[T(12)]] },
    { id: T(12), type: 'function', name: 'doğrula (güç)', outputs: 2, x: 400, wires: [[T(13)], [T(8)]],
      func: `const a = msg.payload && msg.payload.acik;\nif (typeof a !== 'boolean') { msg.statusCode = 400; msg.headers = ${JSON.stringify(hdr)}; msg.payload = {ok:false, hata:'acik true/false olmalı'}; return [null, msg]; }\nmsg.acik = a;\nreturn [msg, null];` },
    { id: T(13), type: 'file in', name: 'token oku', filename: TOKEN_FILE, filenameType: 'str', format: 'utf8', chunk: false, sendError: false, encoding: 'utf8', allProps: false, x: 620, wires: [[T(14)]] },
    { id: T(14), type: 'function', name: 'iHost: Isıtma Modu', outputs: 1, x: 840, wires: [[T(15)]],
      func: `msg.method = 'PUT';\nmsg.url = '${IHOST}/devices/d450a6e4-2168-4295-8702-ae33804154da';\nmsg.headers = {Authorization: 'Bearer ' + String(msg.payload).trim(), 'Content-Type': 'application/json'};\nmsg.payload = JSON.stringify({state: {power: {powerState: msg.acik ? 'on' : 'off'}}});\nreturn msg;` },
    { id: T(15), type: 'http request', name: 'iHost PUT', method: 'use', ret: 'obj', paytoqs: 'ignore', url: '', tls: '', persist: false, proxy: '', insecureHTTPParser: false, authType: '', senderr: false, headers: [], x: 1040, wires: [[T(16)]] },
    { id: T(16), type: 'function', name: 'cevap (güç)', outputs: 1, x: 1240, wires: [[T(8)]],
      func: `const b = (typeof msg.payload === 'object' && msg.payload) || {};\nconst ok = b.error === 0;\nmsg.statusCode = ok ? 200 : 502;\nmsg.headers = ${JSON.stringify(hdr)};\nmsg.payload = ok ? {ok:true, acik: msg.acik} : {ok:false, hata: 'iHost: ' + (b.message || b.error || 'yanıt yok')};\nreturn msg;` },
    { id: T(17), type: 'catch', name: 'token yok (güç)', scope: [T(13)], uncaught: false, x: 190, wires: [[T(18)]] },
    { id: T(18), type: 'function', name: '500', outputs: 1, x: 400, wires: [[T(8)]],
      func: `msg.statusCode = 500;\nmsg.headers = ${JSON.stringify(hdr)};\nmsg.payload = {ok:false, hata:'iHost anahtarı okunamadı'};\nreturn msg;` },
  ];
  for (const nd of nodesT) { nd.z = TAB; nd.y = (y += 50); nodes.push(nd); }
}

writeFileSync(join(here, 'flow.json'), JSON.stringify(nodes, null, 1));
console.log(`flow.json yazıldı: ${nodes.length} düğüm, panel.html ${html.length} bayt`);
