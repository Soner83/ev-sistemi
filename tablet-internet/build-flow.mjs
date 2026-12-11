// Tablet İnternet → iHost köprüsü (Node-RED ayrı sekme). Modem: TP-Link EX520v, Ebeveyn Kontrolü profili "huuuu".
// iHost'ta sanal anahtar "TABLET İNTERNETİ": açık = tabletlerde internet var, kapalı = kesik.
//   GET  /tablet/ayar         kullanıcı adı + şifre giriş sayfası (kullanıcı kendisi girer)
//   POST /tablet/api/kimlik   {kullanici, sifre} → modemde dener, doğruysa /data/tablet-internet/kimlik.json
//   GET  /tablet/api/durum    {acik, zaman, hata, kayit}
//   POST /tablet/api/ayarla   {acik}  (yalnız 192.168.1.x / iHost)
//   POST /tablet/service      iHost servis adresi (yalnız iHost'tan)
// Kullanım: node build-flow.mjs → flow.json · ilk kez POST /flow, sonra PUT /flow/<TAB> · geri alma: DELETE /flow/<TAB> + iHost'tan cihazı sil
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const TAB = existsSync(new URL('tab-id.txt', here)) ? readFileSync(new URL('tab-id.txt', here), 'utf8').trim() : 'ti00000000000000';
const PROFIL = 'huuuu';
const AD = 'TABLET İNTERNETİ';
const T3 = 'tablet-internet-huuuu';
const LIBS = [{ var: 'crypto', module: 'crypto' }, { var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }];

const COMMON = String.raw`
const DIR = '/data/tablet-internet';
const KIMLIK = DIR + '/kimlik.json';
const DURUM = DIR + '/durum.json';
const PROFIL = ${JSON.stringify(PROFIL)};
const AD = ${JSON.stringify(AD)};
const T3 = ${JSON.stringify(T3)};
const SERVICE_ADDR = 'http://192.168.1.112:1880/tablet/service';
function readJson(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }
function writeJson(f, o) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1), { mode: 0o600 }); }
function istek(o, govde) {
  return new Promise((ok, red) => {
    const r = http.request(o, (res) => { let b = ''; res.setEncoding('utf8'); res.on('data', (c) => b += c); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body: b })); });
    r.setTimeout(15000, () => r.destroy(new Error('zaman aşımı')));
    r.on('error', red); if (govde != null) r.write(govde); r.end();
  });
}
// ---- TP-Link EX520v (cgi_gdpr: RSA-512 dolgusuz imza + AES-128-CBC) ----
function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
function rakam(n) { const b = crypto.randomBytes(n); let s = ''; for (const x of b) s += String(x % 10); return s; }
class Modem {
  constructor() { this.cerez = ''; this.token = '0'; }
  async http(yol, govde, tokenli) {
    const h = { Referer: 'http://192.168.1.1/' };
    if (this.cerez) h.Cookie = this.cerez;
    if (tokenli) h.TokenID = this.token;
    if (govde != null) { h['Content-Type'] = 'text/plain'; h['Content-Length'] = Buffer.byteLength(govde); }
    const r = await istek({ hostname: '192.168.1.1', port: 80, path: yol, method: govde == null ? 'GET' : 'POST', headers: h }, govde);
    const sc = r.headers['set-cookie']; if (sc) this.cerez = sc.map((c) => c.split(';')[0]).join('; ');
    return r.body;
  }
  rsa(s) {
    const b = Buffer.from(s, 'utf8'); let out = '';
    for (let p = 0; p < b.length; p += 64) {
      const blok = Buffer.alloc(64); b.copy(blok, 0, p, Math.min(p + 64, b.length));
      out += modPow(BigInt('0x' + blok.toString('hex')), this.e, this.n).toString(16).padStart(128, '0');
    }
    return out;
  }
  aes(sifrele, veri) {
    const c = (sifrele ? crypto.createCipheriv : crypto.createDecipheriv)('aes-128-cbc', Buffer.from(this.key, 'utf8'), Buffer.from(this.iv, 'utf8'));
    return Buffer.concat([c.update(veri), c.final()]);
  }
  async gonder(json, giris) {
    const veri = this.aes(true, Buffer.from(json, 'utf8')).toString('base64');
    const imza = (giris ? 'key=' + this.key + '&iv=' + this.iv + '&' : '') + 'h=' + this.hash + '&s=' + (this.seq + veri.length);
    const c = (await this.http('/cgi_gdpr?9', 'sign=' + this.rsa(imza) + '\r\ndata=' + veri + '\r\n', !giris)).trim();
    if (!c) return '';
    try { return this.aes(false, Buffer.from(c, 'base64')).toString('utf8'); } catch (e) { return c; }
  }
  async giris(k) {
    const p = await this.http('/cgi/getGDPRParm', '', false);
    this.n = BigInt('0x' + /nn="([0-9a-fA-F]+)"/.exec(p)[1]);
    this.e = BigInt('0x' + /ee="([0-9a-fA-F]+)"/.exec(p)[1]);
    this.seq = Number(/seq="(\d+)"/.exec(p)[1]);
    this.key = rakam(16); this.iv = rakam(16);
    this.hash = crypto.createHash('md5').update(k.kullanici + k.sifre, 'utf8').digest('hex');
    const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');
    const c = await this.gonder(JSON.stringify({ data: { UserName: b64(k.kullanici), Passwd: b64(k.sifre), Action: '1', stack: '0,0,0,0,0,0', pstack: '0,0,0,0,0,0' }, operation: 'cgi', oid: '/cgi/login' }) + '\r\n', true);
    if (/71233/.test(c)) { const e = new Error('Modem: kullanıcı adı veya şifre yanlış'); e.yanlis = true; throw e; }
    if (!/\$\.ret\s*=\s*0\s*;/.test(c) && !/"success"\s*:\s*true/.test(c)) throw new Error('Modem girişi olmadı: ' + c.slice(0, 80));
    const ana = await this.http('/', null, false);
    const m = /token\s*=\s*"([^"]+)"/.exec(ana); if (!m) throw new Error('Modem anahtarı bulunamadı');
    this.token = m[1];
  }
  async cikis() { try { await this.gonder(JSON.stringify({ data: { stack: '0,0,0,0,0,0', pstack: '0,0,0,0,0,0' }, operation: 'cgi', oid: '/cgi/logout' }) + '\r\n', false); } catch (e) {} }
  async islem(operation, oid, data) {
    const c = await this.gonder(JSON.stringify({ data: Object.assign({ stack: '0,0,0,0,0,0', pstack: '0,0,0,0,0,0' }, data || {}), operation, oid }) + '\r\n', false);
    let j; try { j = JSON.parse(c); } catch (e) { throw new Error('Modem yanıtı okunamadı: ' + c.slice(0, 80)); }
    if (!j.success && j.errorcode !== 0) throw new Error('Modem hata ' + j.errorcode);
    return j.data;
  }
  async profil() {
    const l = await this.islem('gl', 'DEV2_PC_PROFILE');
    const p = (Array.isArray(l) ? l : []).find((x) => x.name === PROFIL);
    if (!p) throw new Error('Modemde "' + PROFIL + '" profili yok');
    return p;
  }
}
// Tek seferde bir modem işlemi (aynı anda iki giriş modemi şaşırtır)
async function modemIle(fn) {
  const k = readJson(KIMLIK, null);
  if (!k) throw new Error('Modem kullanıcı adı/şifresi girilmedi (/tablet/ayar)');
  while (flow.get('mesgul') && Date.now() - flow.get('mesgul') < 60000) await new Promise((r) => setTimeout(r, 300));
  flow.set('mesgul', Date.now());
  const m = new Modem();
  try { await m.giris(k); return await fn(m); }
  finally { await m.cikis(); flow.set('mesgul', 0); }
}
async function durumOku() { return modemIle(async (m) => (await m.profil()).status === '1'); }
async function durumYaz(acik) {
  return modemIle(async (m) => {
    const p = await m.profil();
    await m.islem('so', 'DEV2_PC_PROFILE', { status: acik ? '1' : '0', stack: p.stack });
    return (await m.profil()).status === '1';
  });
}
// ---- iHost ----
async function ihost(event) {
  const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
  const body = JSON.stringify({ event });
  const r = await istek({ hostname: '192.168.1.112', port: 80, path: '/open-api/v2/rest/thirdparty/event', method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, body);
  let j; try { j = JSON.parse(r.body); } catch (e) { j = { ham: r.body.slice(0, 200) }; }
  return { status: r.status, json: j };
}
const durumState = (acik) => ({ power: { powerState: acik ? 'on' : 'off' } });
async function kaydet(acik) {
  const ep = { third_serial_number: T3, name: AD, display_category: 'switch', capabilities: [{ capability: 'power', permission: '1100' }],
    state: durumState(acik), manufacturer: 'TP-Link', model: 'EX520v ebeveyn kontrolü', firmware_version: '1.0.0', service_address: SERVICE_ADDR, tags: { kaynak: 'tablet-internet' } };
  const r = await ihost({ header: { name: 'DiscoveryRequest', message_id: crypto.randomUUID(), version: '2' }, payload: { endpoints: [ep] } });
  const sn = r.json && r.json.payload && r.json.payload.endpoints && r.json.payload.endpoints[0] && r.json.payload.endpoints[0].serial_number;
  if (!sn) throw new Error('iHost kayıt başarısız: ' + JSON.stringify(r.json).slice(0, 200));
  return { serial_number: sn, third_serial_number: T3 };
}
async function bildir(acik) {
  const d = readJson(DURUM, {});
  if (!d.kayit) { d.kayit = await kaydet(acik); }
  else {
    const r = await ihost({ header: { name: 'DeviceStatesChangeReport', message_id: crypto.randomUUID(), version: '2' }, endpoint: d.kayit, payload: { state: durumState(acik) } });
    if (r.status !== 200 || (r.json && r.json.header && r.json.header.name === 'ErrorResponse')) {
      // cihaz iHost'tan silinmiş olabilir → yeniden kaydet
      d.kayit = await kaydet(acik);
    }
  }
  d.acik = acik; d.zaman = new Date().toISOString(); d.hata = null; writeJson(DURUM, d);
}
const yerelMi = (msg, sadeceIhost) => {
  const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '').replace(/^::ffff:/, '');
  return sadeceIhost ? /^(127\.0\.0\.1|192\.168\.1\.112|::1)$/.test(ip) : /^(127\.0\.0\.1|::1|192\.168\.1\.\d+)$/.test(ip);
};
const hataYaz = (e) => { const d = readJson(DURUM, {}); d.hata = String(e.message || e).slice(0, 150); d.hataZaman = new Date().toISOString(); writeJson(DURUM, d); };
`;

let i = 0; const id = () => 'ti' + TAB.slice(0, 4) + String(++i).padStart(10, '0');
const nodes = [];
const add = (o) => { o.id ??= id(); o.z = TAB; nodes.push(o); return o.id; };
const jsonRes = (y) => add({ type: 'http response', name: 'json', statusCode: '', headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, x: 680, y, wires: [] });

// 1) 5 dk'da bir modem durumunu oku, iHost'a bildir
{
  const fn = add({ type: 'function', name: 'modem → iHost', libs: LIBS, outputs: 0, x: 400, y: 60, wires: [], func: COMMON + String.raw`
if (!fs.existsSync(KIMLIK)) { node.status({ fill: 'yellow', shape: 'ring', text: 'şifre girilmedi' }); return null; }
try {
  const acik = await durumOku();
  const d = readJson(DURUM, {});
  if (!d.kayit || d.acik !== acik) await bildir(acik); else { d.zaman = new Date().toISOString(); d.hata = null; writeJson(DURUM, d); }
  node.status({ fill: acik ? 'green' : 'red', shape: 'dot', text: (acik ? 'açık ' : 'kesik ') + new Date().toLocaleTimeString('tr-TR') });
} catch (e) { hataYaz(e); node.status({ fill: 'red', shape: 'ring', text: String(e.message).slice(0, 40) }); }
return null;` });
  add({ type: 'inject', name: '5 dk', props: [], repeat: '300', crontab: '', once: true, onceDelay: '15', topic: '', x: 150, y: 60, wires: [[fn]] });
}
// 2) iHost servis adresi
{
  const res = jsonRes(140);
  const fn = add({ type: 'function', name: 'iHost komutu', libs: LIBS, outputs: 1, x: 400, y: 140, wires: [[res]], func: COMMON + String.raw`
const d = (msg.payload && msg.payload.directive) || {};
const h = d.header || {}; const ver = h.version || '2';
const cevap = (name, payload) => { msg.payload = { event: { header: { name, message_id: h.message_id || '', version: ver }, payload } }; return msg; };
if (!yerelMi(msg, true)) { msg.statusCode = 403; return cevap('ErrorResponse', { type: 'INVALID_DIRECTIVE', description: 'forbidden' }); }
if (h.name !== 'UpdateDeviceStates') return cevap('Response', {});
const ps = d.payload && d.payload.state && d.payload.state.power && d.payload.state.power.powerState;
if (ps !== 'on' && ps !== 'off') return cevap('ErrorResponse', { type: 'INVALID_DIRECTIVE', description: 'powerState' });
try {
  const acik = await durumYaz(ps === 'on');
  const s = readJson(DURUM, {}); s.acik = acik; s.zaman = new Date().toISOString(); s.hata = null; s.sonKomut = 'iHost ' + ps; writeJson(DURUM, s);
  if (acik !== (ps === 'on')) return cevap('ErrorResponse', { type: 'ENDPOINT_UNREACHABLE', description: 'modem değişikliği göstermiyor' });
  return cevap('UpdateDeviceStatesResponse', {});
} catch (e) { hataYaz(e); return cevap('ErrorResponse', { type: 'ENDPOINT_UNREACHABLE', description: String(e.message).slice(0, 100) }); }` });
  add({ type: 'http in', name: 'POST /tablet/service', url: '/tablet/service', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 140, wires: [[fn]] });
}
// 3) Durum
{
  const res = jsonRes(220);
  const fn = add({ type: 'function', name: 'durum', libs: LIBS, outputs: 1, x: 400, y: 220, wires: [[res]], func: COMMON + String.raw`
const d = readJson(DURUM, {});
msg.payload = { sifreVar: fs.existsSync(KIMLIK), acik: d.acik, zaman: d.zaman, hata: d.hata || null, hataZaman: d.hataZaman || null, kayit: d.kayit || null, sonKomut: d.sonKomut || null, profil: PROFIL };
return msg;` });
  add({ type: 'http in', name: 'GET /tablet/api/durum', url: '/tablet/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 220, wires: [[fn]] });
}
// 4) Ayarla (yerel ağ): {acik}
{
  const res = jsonRes(300);
  const fn = add({ type: 'function', name: 'aç/kes', libs: LIBS, outputs: 1, x: 400, y: 300, wires: [[res]], func: COMMON + String.raw`
if (!yerelMi(msg)) { msg.statusCode = 403; msg.payload = { ok: false }; return msg; }
const b = msg.payload || {};
if (typeof b.acik !== 'boolean') { msg.statusCode = 400; msg.payload = { ok: false, hata: 'acik true/false olmalı' }; return msg; }
try {
  const acik = await durumYaz(b.acik);
  await bildir(acik);
  const s = readJson(DURUM, {}); s.sonKomut = 'api ' + (b.acik ? 'aç' : 'kes'); writeJson(DURUM, s);
  msg.payload = { ok: acik === b.acik, acik };
} catch (e) { hataYaz(e); msg.statusCode = 502; msg.payload = { ok: false, hata: e.message }; }
return msg;` });
  add({ type: 'http in', name: 'POST /tablet/api/ayarla', url: '/tablet/api/ayarla', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 300, wires: [[fn]] });
}
// 4b) Zaman otomasyonu (2026-12-04, kullanıcı isteği; İstanbul saati):
//   Pazar–Perşembe geceleri 23:30 kes (ertesi gün okul/iş), Cuma ve Cumartesi geceleri 00:30 kes (Cumartesi/Pazar sabahı),
//   her gün 10:00 aç. Dakikada bir bakar; modem hata verirse 10 dk boyunca yeniden dener. Elle yapılan değişikliğe karışmaz.
{
  const fn = add({ type: 'function', name: 'zaman otomasyonu', libs: LIBS, outputs: 0, x: 400, y: 740, wires: [], func: COMMON + String.raw`
if (!fs.existsSync(KIMLIK)) return null;
const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
const gun = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday); // 0 = Pazar
const dk = Number(p.hour) * 60 + Number(p.minute), tarih = p.year + '-' + p.month + '-' + p.day;
const PLAN = [
  { ad: 'kes 23:30', dk: 23 * 60 + 30, gunler: [0, 1, 2, 3, 4], acik: false },
  { ad: 'kes 00:30', dk: 30, gunler: [6, 0], acik: false },
  { ad: 'aç 10:00', dk: 10 * 60, gunler: [0, 1, 2, 3, 4, 5, 6], acik: true },
];
const yapilan = context.get('yapilan') || {}, hatali = context.get('hatali') || {};
// Sahne günlüğü için olay kaydı (Cast Tema okur: /data/tema/internet.json, son 30)
const olayYaz = (acik, ok, hata) => { try { const F = '/data/tema/internet.json', j = readJson(F, { olaylar: [] }); j.olaylar = (j.olaylar || []).concat([{ zaman: Date.now(), acik, ok, hata: hata || undefined }]).slice(-30); writeJson(F, j); } catch (e) {} };
for (const o of PLAN) {
  if (!o.gunler.includes(gun) || dk < o.dk || dk >= o.dk + 10) continue;
  const anahtar = tarih + ' ' + o.ad;
  if (yapilan[anahtar]) continue;
  try {
    const acik = await durumYaz(o.acik);
    await bildir(acik);
    const s = readJson(DURUM, {}); s.sonKomut = 'otomasyon ' + o.ad; writeJson(DURUM, s);
    if (acik === o.acik) { yapilan[anahtar] = Date.now(); olayYaz(o.acik, true); node.status({ fill: acik ? 'green' : 'red', shape: 'dot', text: o.ad + ' ✓ ' + tarih }); }
  } catch (e) { hataYaz(e); if (!hatali[anahtar]) { hatali[anahtar] = Date.now(); olayYaz(o.acik, false, String(e.message || e).slice(0, 60)); } node.status({ fill: 'red', shape: 'ring', text: o.ad + ' hata: ' + String(e.message).slice(0, 30) }); }
}
for (const k of Object.keys(yapilan)) if (Date.now() - yapilan[k] > 3 * 86400000) delete yapilan[k];
for (const k of Object.keys(hatali)) if (Date.now() - hatali[k] > 3 * 86400000) delete hatali[k];
context.set('yapilan', yapilan); context.set('hatali', hatali);
return null;` });
  add({ type: 'inject', name: '1 dk', props: [], repeat: '60', crontab: '', once: true, onceDelay: '30', topic: '', x: 150, y: 740, wires: [[fn]] });
}
// 4c) Tablet bekçisi (2026-12-11): tabletler rastgele ("özel") MAC'e geçince engel tanımıyor.
//   5 dakikada bir modemin cihaz listesine bakar; adı Galaxy-Tab / S19-Max-Pro / Tablet olan ama "huuuu" profilinde olmayan
//   MAC'i profile ekler. iHost tableti (62:A6:D1:3D:CF:0D, adı yalnız "Tablet") ve "Tablet Şarjı" prizi hariç. Turda en çok 3 ekleme.
{
  const fn = add({ type: 'function', name: 'tablet bekçisi', libs: LIBS, outputs: 0, x: 400, y: 820, wires: [], func: COMMON + String.raw`
if (!fs.existsSync(KIMLIK)) return null;
const HARIC_MAC = ['62:A6:D1:3D:CF:0D'];
const tabletMi = (ad) => { const s = String(ad || '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim(); return /galaxy[- ]?tab|s19[- ]?max|tablet/i.test(s) && !/şarj|sarj/i.test(s) && !/^tablet$/i.test(s); };
try {
  const eklenen = await modemIle(async (m) => {
    const p = await m.profil();
    const bilinen = new Set((await m.islem('gl', 'DEV2_PC_PROFILE_DEVICE')).map((d) => String(d.deviceMac).toUpperCase()));
    const hosts = await m.islem('gl', 'DEV2_HOST_ENTRY');
    const yeni = [];
    for (const h of (Array.isArray(hosts) ? hosts : [])) {
      const mac = String(h.physAddress || '').toUpperCase(), ad = String(h.hostName || '').trim();
      if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac) || bilinen.has(mac) || HARIC_MAC.includes(mac) || !tabletMi(ad)) continue;
      yeni.push({ mac, ad });
    }
    const ok = [];
    for (const y of yeni.slice(0, 3)) { await m.islem('ao', 'DEV2_PC_PROFILE_DEVICE', { pstack: p.stack, deviceMac: y.mac, entryName: y.ad, clientType: '' }); ok.push(y); }
    return { ok, bekleyen: Math.max(0, yeni.length - 3) };
  });
  if (eklenen.ok.length) {
    const F = '/data/tablet-bekci.json', j = readJson(F, { olaylar: [] });
    j.olaylar = (j.olaylar || []).concat(eklenen.ok.map((y) => ({ zaman: Date.now(), mac: y.mac, ad: y.ad }))).slice(-50); writeJson(F, j);
    node.warn('Profile eklendi: ' + eklenen.ok.map((y) => y.mac + ' ' + y.ad).join(', '));
  }
  node.status({ fill: 'green', shape: 'dot', text: 'tamam ' + new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul' }) + (eklenen.ok.length ? ' · +' + eklenen.ok.length : '') });
} catch (e) { node.status({ fill: 'red', shape: 'ring', text: String(e.message || e).slice(0, 40) }); }
return null;` });
  add({ type: 'inject', name: '5 dk', props: [], repeat: '300', crontab: '', once: true, onceDelay: '60', topic: '', x: 150, y: 820, wires: [[fn]] });
}
// 5) Kimlik kaydet (yerel ağ): modemde dener, doğruysa kaydeder ve iHost'a cihazı ekler
{
  const res = jsonRes(380);
  const fn = add({ type: 'function', name: 'şifre kaydet', libs: LIBS, outputs: 1, x: 400, y: 380, wires: [[res]], func: COMMON + String.raw`
if (!yerelMi(msg)) { msg.statusCode = 403; msg.payload = { ok: false }; return msg; }
const b = msg.payload || {};
const k = { kullanici: String(b.kullanici || '').trim(), sifre: String(b.sifre || '') };
if (!k.kullanici || !k.sifre || k.kullanici.length > 64 || k.sifre.length > 128) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'kullanıcı adı ve şifre gerekli' }; return msg; }
while (flow.get('mesgul') && Date.now() - flow.get('mesgul') < 60000) await new Promise((r) => setTimeout(r, 300));
flow.set('mesgul', Date.now());
const m = new Modem(); let acik;
try { await m.giris(k); acik = (await m.profil()).status === '1'; }
catch (e) { msg.statusCode = e.yanlis ? 401 : 502; msg.payload = { ok: false, hata: e.message }; return msg; }
finally { await m.cikis(); flow.set('mesgul', 0); }
writeJson(KIMLIK, k);
try { await bildir(acik); msg.payload = { ok: true, acik }; }
catch (e) { hataYaz(e); msg.payload = { ok: true, acik, ihostHata: e.message }; }
return msg;` });
  add({ type: 'http in', name: 'POST /tablet/api/kimlik', url: '/tablet/api/kimlik', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 380, wires: [[fn]] });
}
// 6) Şifre giriş sayfası
{
  const html = readFileSync(new URL('ayar.html', here), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 680, y: 460, wires: [] });
  const fn = add({ type: 'function', name: 'ayar sayfası', outputs: 1, x: 400, y: 460, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /tablet/ayar', url: '/tablet/ayar', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 460, wires: [[fn]] });
}
// 7) Telefon sayfası (büyük aç/kapa düğmesi) + ana ekran simgesi
{
  const html = readFileSync(new URL('telefon.html', here), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 680, y: 540, wires: [] });
  const fn = add({ type: 'function', name: 'telefon sayfası', outputs: 1, x: 400, y: 540, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /tablet', url: '/tablet', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 540, wires: [[fn]] });
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2fd98c"/><stop offset="1" stop-color="#14855a"/></linearGradient></defs><rect width="180" height="180" rx="40" fill="url(#g)"/><g fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round"><path d="M30 72a85 85 0 0 1 120 0"/><path d="M51 96a55 55 0 0 1 78 0"/><path d="M72 120a25 25 0 0 1 36 0"/></g><circle cx="90" cy="142" r="9" fill="#fff"/></svg>';
  const png = readFileSync(new URL('ikon.png', here)).toString('base64');
  const res3 = add({ type: 'http response', name: 'png', statusCode: '200', headers: { 'content-type': 'image/png', 'cache-control': 'max-age=86400' }, x: 680, y: 660, wires: [] });
  const fn3 = add({ type: 'function', name: 'simge png', outputs: 1, x: 400, y: 660, wires: [[res3]], func: 'msg.payload = Buffer.from(' + JSON.stringify(png) + ", 'base64');\nreturn msg;" });
  add({ type: 'http in', name: 'GET /tablet/ikon.png', url: '/tablet/ikon.png', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 660, wires: [[fn3]] });
  const res2 = add({ type: 'http response', name: 'svg', statusCode: '200', headers: { 'content-type': 'image/svg+xml', 'cache-control': 'max-age=86400' }, x: 680, y: 600, wires: [] });
  const fn2 = add({ type: 'function', name: 'simge', outputs: 1, x: 400, y: 600, wires: [[res2]], func: 'msg.payload = ' + JSON.stringify(svg) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /tablet/ikon.svg', url: '/tablet/ikon.svg', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 600, wires: [[fn2]] });
}

const flow = { id: TAB, label: 'Tablet İnternet', info: 'Modem (TP-Link EX520v) Ebeveyn Kontrolü profili "' + PROFIL + '" → iHost anahtarı "' + AD + '". Kaynak: tablet-internet\\\\', nodes };
if (TAB === 'ti00000000000000') { delete flow.id; flow.nodes.forEach((x) => { delete x.z; }); }
writeFileSync(new URL('flow.json', here), JSON.stringify(flow, null, 1));
console.log('flow.json yazıldı:', nodes.length, 'düğüm, sekme', TAB);
