// SONER SMART HOME – NSPanel için AYRI Node-RED sekmesi (kaynak).
// Yalnız flow.json üretir. Node-RED'e YÜKLEMEZ (bu aşamada yükleme kodu bilerek yok).
//   GET  /nspanel/api/durum     → ekran için küçük JSON (mevcut GET /panel/api/devices'i okur)
//   POST /nspanel/api/komut     → {a:"hol"|"led3"|"p12_kapat"|...}  (yalnız 192.168.1.x / yerel)
//                                  mevcut PUT /panel/api/devices/<sn> adresini çağırır
//   GET  /nspanel/tft           → /data/nspanel/soner.tft (ileride ekran dosyası yüklemek için; yoksa 404)
// Mevcut sekmelere ve API'lere dokunmaz; onları yalnız HTTP ile çağırır.
// Çalıştır: node build-flow.mjs   → flow.json
import { readFileSync, writeFileSync } from 'fs';
const here = new URL('./', import.meta.url);
const MANTIK = readFileSync(new URL('mantik.js', here), 'utf8');
const TAB = 'b5a1c0de0e5e7a01';
const nodes = [{ id: TAB, type: 'tab', label: 'NSPanel', disabled: false, info: 'SONER SMART HOME – NSPanel EU ekranı. Kaynak: nspanel\\node-red\\build-flow.mjs' }];
let sira = 0;
const add = (n) => { n.id = n.id || 'b5a1c0de' + String(++sira).padStart(8, '0'); n.z = TAB; nodes.push(n); return n.id; };
const LIBS = [{ var: 'http', module: 'http' }, { var: 'fs', module: 'fs' }];

// Ortak: yerel Node-RED'e istek (mevcut Ev Paneli API'si)
const ORTAK = MANTIK + String.raw`
const NR = { host: '127.0.0.1', port: 1880 };
function istek(yontem, yol, govde, sure) {
  return new Promise((ok) => {
    const veri = govde ? JSON.stringify(govde) : null;
    const r = http.request({ ...NR, path: yol, method: yontem, timeout: sure || 4000,
      headers: veri ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(veri) } : {} }, (c) => {
      let s = ''; c.setEncoding('utf8'); c.on('data', d => s += d);
      c.on('end', () => { let j = null; try { j = JSON.parse(s); } catch (e) {} ok({ kod: c.statusCode, j }); });
    });
    r.on('timeout', () => r.destroy(new Error('zaman aşımı')));
    r.on('error', (e) => ok({ kod: 0, hata: e.message }));
    if (veri) r.write(veri); r.end();
  });
}
async function liste() {
  const on = context.get('liste');
  if (on && Date.now() - on.t < 1000) return on.j;
  const c = await istek('GET', '/panel/api/devices');
  if (c.kod === 200 && c.j) { context.set('liste', { t: Date.now(), j: c.j }); return c.j; }
  return null;
}
function cevap(kod, govde) { msg.statusCode = kod; msg.headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }; msg.payload = govde; return msg; }
`;

const yanit = add({ type: 'http response', name: 'cevap', statusCode: '', headers: {}, x: 640, y: 80, wires: [] });

// 1) Durum
{
  const fn = add({ type: 'function', name: 'durum', libs: LIBS, outputs: 1, x: 400, y: 80, wires: [[yanit]], func: ORTAK + String.raw`
const j = await liste();
if (!j) return cevap(502, { ok: 0 });
return cevap(200, NSP.durum(j));` });
  add({ type: 'http in', name: 'GET /nspanel/api/durum', url: '/nspanel/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 170, y: 80, wires: [[fn]] });
}

// 2) Komut
{
  const fn = add({ type: 'function', name: 'komut', libs: LIBS, outputs: 1, x: 400, y: 140, wires: [[yanit]], func: ORTAK + String.raw`
if (!NSP.izinli(msg.req.ip)) return cevap(403, { ok: 0, hata: 'izin yok' });
const a = msg.payload && typeof msg.payload === 'object' ? String(msg.payload.a || '') : '';
if (!/^[a-z0-9_]{1,24}$/.test(a)) return cevap(400, { ok: 0, hata: 'anahtar' });
const j = await liste();
if (!j) return cevap(502, { ok: 0, hata: 'liste alınamadı' });
const p = NSP.plan(a, j);
if (p.hata) return cevap(400, { ok: 0, hata: p.hata });
const sonuc = [];
for (const x of p.is) {
  const c = await istek('PUT', '/panel/api/devices/' + encodeURIComponent(x.sn), { state: x.state });
  sonuc.push({ sn: x.sn.slice(0, 8), kod: c.kod, hata: c.j ? c.j.error : c.hata });
}
context.set('liste', null); // sonraki durum taze okunur
const ok = sonuc.every(s => s.kod === 200 && !s.hata);
node.status({ fill: ok ? 'green' : 'red', shape: 'dot', text: a + ' ' + (ok ? 'ok' : 'hata') });
return cevap(ok ? 200 : 502, { ok: ok ? 1 : 0, n: sonuc.length, sonuc });` });
  add({ type: 'http in', name: 'POST /nspanel/api/komut', url: '/nspanel/api/komut', method: 'post', upload: false, swaggerDoc: '', x: 170, y: 140, wires: [[fn]] });
}

// 3) Ekran dosyası (ileride FlashNextion için)
{
  const res = add({ type: 'http response', name: 'dosya', statusCode: '', headers: {}, x: 640, y: 200, wires: [] });
  const fn = add({ type: 'function', name: 'tft oku', libs: LIBS, outputs: 1, x: 400, y: 200, wires: [[res]], func: String.raw`
const D = '/data/nspanel/soner.tft';
try { msg.payload = fs.readFileSync(D); msg.statusCode = 200; msg.headers = { 'content-type': 'application/octet-stream', 'content-length': msg.payload.length }; }
catch (e) { msg.statusCode = 404; msg.headers = { 'content-type': 'text/plain' }; msg.payload = 'yok'; }
return msg;` });
  add({ type: 'http in', name: 'GET /nspanel/tft', url: '/nspanel/tft', method: 'get', upload: false, swaggerDoc: '', x: 150, y: 200, wires: [[fn]] });
}

writeFileSync(new URL('flow.json', here), JSON.stringify(nodes, null, 1));
console.log('flow.json yazıldı:', nodes.length, 'düğüm (sekme dahil). Node-RED\'e yüklenmedi.');
