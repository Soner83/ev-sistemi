// Smart Life (Tuya) → iHost köprüsü — Node-RED akışını üretir (kopru-flow.json). Ayrı sekme; diğer akışlara dokunmaz.
// Kullanım: node build-flow.mjs  → POST /flow (yeni sekme) veya PUT /flow/<TAB> (güncelleme). Geri almak: DELETE /flow/<TAB> + iHost'tan sanal cihazları sil.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));

export const TAB = 'a7c1e5d90b3f4268';
const DEVICES = [
  { id: 'bff40fbc0bf53095d2rqgq', name: 'Lambader (Smart Life)', kind: 'light', model: 'dj' },
  { id: 'bfc05ccbfcc58aab884vuq', name: 'Annem Priz (Smart Life)', kind: 'plug', model: 'cz' },
];

let n = 0;
const nid = () => 'tyk' + String(++n).padStart(13, '0');
const nodes = [];
let y = 60;
const add = (o) => { o.id ??= nid(); o.z = TAB; o.y ??= y; nodes.push(o); return o.id; };
const row = () => (y += 80);
const LIBS = [{ var: 'crypto', module: 'crypto' }, { var: 'fs', module: 'fs' }, { var: 'https', module: 'https' }, { var: 'http', module: 'http' }];

const COMMON = String.raw`
const DIR = '/data/tuya-kopru';
const SESSION_FILE = DIR + '/oturum.json';
const STATE_FILE = DIR + '/durum.json';
const IHOST_TOKEN_FILE = '/data/ev-paneli-token.txt';
const SERVICE_ADDR = 'http://192.168.1.112:1880/tuya/service';
const CLIENT_ID = 'HA_3y9q4ak7g4ephrvke';
const DEVICES = ${JSON.stringify(DEVICES)};
function readJson(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }
function writeJson(f, o) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1)); }
function req(opts, body) {
  return new Promise((res, rej) => {
    const lib = opts.protocol === 'http:' ? http : https;
    const r = lib.request(opts, (resp) => { let d = ''; resp.setEncoding('utf8'); resp.on('data', (c) => d += c); resp.on('end', () => res({ status: resp.statusCode, body: d })); });
    r.setTimeout(8000, () => r.destroy(new Error('zaman aşımı')));
    r.on('error', rej); if (body) r.write(body); r.end();
  });
}
// ---- Tuya (Smart Life) bulut istemcisi ----
const nonce = () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let s = ''; for (let i = 0; i < 12; i++) s += a[crypto.randomInt(a.length)]; return Buffer.from(s); };
function enc(text, key) { const iv = nonce(); const c = crypto.createCipheriv('aes-128-gcm', Buffer.from(key), iv); const d = Buffer.concat([c.update(text, 'utf8'), c.final()]); return Buffer.concat([iv, d, c.getAuthTag()]).toString('base64'); }
function dec(b64, key) { const b = Buffer.from(b64, 'base64'); const d = crypto.createDecipheriv('aes-128-gcm', Buffer.from(key), b.subarray(0, 12)); d.setAuthTag(b.subarray(b.length - 16)); return Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]).toString('utf8'); }
async function tuya(S, method, path, params, body, yenileme) {
  if (!yenileme && S.expire - 120000 < Date.now()) await tuyaYenile(S);
  const rid = crypto.randomUUID();
  const hashKey = crypto.createHash('md5').update(rid + S.refresh_token).digest('hex');
  const secret = crypto.createHmac('sha256', rid).update(hashKey).digest('hex').slice(0, 16);
  let q = '', b = '', url = path, payload;
  if (params && Object.keys(params).length) { q = enc(JSON.stringify(params), secret); url += '?encdata=' + encodeURIComponent(q); }
  if (body && Object.keys(body).length) { b = enc(JSON.stringify(body), secret); payload = JSON.stringify({ encdata: b }); }
  const h = { 'X-appKey': CLIENT_ID, 'X-requestId': rid, 'X-sid': '', 'X-time': String(Date.now()), 'X-token': S.access_token };
  const signStr = ['X-appKey', 'X-requestId', 'X-sid', 'X-time', 'X-token'].filter((k) => h[k]).map((k) => k + '=' + h[k]).join('||') + q + b;
  h['X-sign'] = crypto.createHmac('sha256', hashKey).update(signStr).digest('hex');
  if (payload) { h['Content-Type'] = 'application/json'; h['Content-Length'] = Buffer.byteLength(payload); }
  const u = new URL(S.endpoint);
  const r = await req({ protocol: 'https:', hostname: u.hostname, path: url, method, headers: h }, payload);
  let j; try { j = JSON.parse(r.body); } catch (e) { throw new Error('Tuya HTTP ' + r.status); }
  if (!j.success) { const e = new Error('Tuya hata: ' + (j.code || r.status) + ' ' + (j.msg || '')); if (/1010|1011|token/i.test(String(j.code) + (j.msg || ''))) e.auth = true; throw e; }
  if (typeof j.result === 'string') { const t = dec(j.result, secret); try { j.result = JSON.parse(t); } catch (e) { j.result = t; } }
  return j.result;
}
async function tuyaYenile(S) {
  const r = await tuya(S, 'GET', '/v1.0/m/token/' + S.refresh_token, null, null, true);
  S.access_token = r.accessToken; S.refresh_token = r.refreshToken;
  S.expire = r.expireTime > 1e11 ? r.expireTime : Date.now() + r.expireTime * 1000;
  writeJson(SESSION_FILE, S);
}
// ---- iHost ----
async function ihost(event) {
  const tok = fs.readFileSync(IHOST_TOKEN_FILE, 'utf8').trim();
  const body = JSON.stringify({ event });
  const r = await req({ protocol: 'http:', hostname: '192.168.1.112', port: 80, path: '/open-api/v2/rest/thirdparty/event', method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, body);
  let j; try { j = JSON.parse(r.body); } catch (e) { j = { raw: r.body.slice(0, 200) }; }
  return { status: r.status, json: j };
}
const third = (d) => 'tuya-' + d.id;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hsv2rgb(h, s, v) { s /= 1000; v /= 1000; const c = v * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = v - c; let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  return { red: Math.round((r + m) * 255), green: Math.round((g + m) * 255), blue: Math.round((b + m) * 255) }; }
function rgb2hsv(r, g, b) { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) { if (mx === r) h = 60 * (((g - b) / d) % 6); else if (mx === g) h = 60 * ((b - r) / d + 2); else h = 60 * ((r - g) / d + 4); } if (h < 0) h += 360;
  return { h: Math.round(h), s: Math.round((mx ? d / mx : 0) * 1000), v: Math.round(mx * 1000) }; }
const sv = (status, code) => { const x = (status || []).find((s) => s.code === code); return x ? x.value : undefined; };
const num = (v) => (v != null && !(typeof v === 'string' && !v.trim()) && Number.isFinite(Number(v)) ? Number(v) : null);
function getHsv(status) {
  const raw = sv(status, 'colour_data_v2');
  if (raw && typeof raw === 'object') return raw;
  try { const p = JSON.parse(raw); if (p && typeof p === 'object') return p; } catch (e) {}
  return null;
}
const tuyaDurum = (S, ids) => tuya(S, 'GET', '/v1.0/m/life/ha/devices/detail', { devIds: Array.isArray(ids) ? ids.join(',') : ids });
const hueFark = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
// Tuya durumu → iHost durumu
function toState(d, status) {
  if (d.kind === 'plug') return { power: { powerState: sv(status, 'switch_1') ? 'on' : 'off' } };
  const hsv = getHsv(status) || { h: 0, s: 0, v: 1000 };
  const colour = sv(status, 'work_mode') === 'colour';
  const bri = colour ? hsv.v : sv(status, 'bright_value_v2');
  return { power: { powerState: sv(status, 'switch_led') ? 'on' : 'off' },
    brightness: { brightness: clamp(Math.round((Number(bri) || 10) / 10), 1, 100) },
    'color-temperature': { colorTemperature: clamp(Math.round((Number(sv(status, 'temp_value_v2')) || 0) / 10), 0, 100) },
    'color-rgb': hsv2rgb(hsv.h, hsv.s, 1000) };
}
const CAPS = {
  light: [{ capability: 'power', permission: '1100' }, { capability: 'brightness', permission: '1100' }, { capability: 'color-temperature', permission: '1100' }, { capability: 'color-rgb', permission: '1100' }],
  plug: [{ capability: 'power', permission: '1100' }],
};
const CAT = { light: 'light', plug: 'switch' };
async function register(info, d, state) {
  const ep = { third_serial_number: third(d), name: d.name, display_category: CAT[d.kind], capabilities: CAPS[d.kind], state,
    manufacturer: 'Tuya / Smart Life', model: d.model, firmware_version: '1.0.0', service_address: SERVICE_ADDR, tags: { kaynak: 'tuya-kopru' } };
  const r = await ihost({ header: { name: 'DiscoveryRequest', message_id: crypto.randomUUID(), version: '2' }, payload: { endpoints: [ep] } });
  const sn = r.json && r.json.payload && r.json.payload.endpoints && r.json.payload.endpoints[0] && r.json.payload.endpoints[0].serial_number;
  info.kayitYaniti = d.name + ': ' + JSON.stringify(r.json).slice(0, 300);
  if (!sn) throw new Error('iHost kayıt başarısız (' + d.name + '): HTTP ' + r.status + ' ' + JSON.stringify(r.json).slice(0, 200));
  return { serial_number: sn, third_serial_number: third(d) };
}
function report(reg, state) { return ihost({ header: { name: 'DeviceStatesChangeReport', message_id: crypto.randomUUID(), version: '2' }, endpoint: reg, payload: { state } }); }
async function online(reg, on) { return ihost({ header: { name: 'DeviceOnlineChangeReport', message_id: crypto.randomUUID(), version: '2' }, endpoint: reg, payload: { online: on } }); }
`;

// 1) Ana döngü: 8 sn'de bir Tuya durumunu oku, değişeni iHost'a bildir
const MAIN = COMMON + String.raw`
if (context.get('busy')) return null;
context.set('busy', true);
const st = readJson(STATE_FILE, { reg: {}, val: {}, on: {} });
const info = flow.get('info') || {};
try {
  const S = readJson(SESSION_FILE, null);
  if (!S || !S.access_token) { node.status({ fill: 'yellow', shape: 'ring', text: 'Tuya oturumu yok' }); info.hata = 'oturum yok'; return null; }
  if (info.authHata && Date.now() - (info.authZaman || 0) < 10 * 60000) { node.status({ fill: 'red', shape: 'ring', text: 'Smart Life girişi gerekli' }); return null; }
  const list = await tuyaDurum(S, DEVICES.map((d) => d.id));
  for (const d of DEVICES) {
    const x = (list || []).find((i) => i.id === d.id);
    if (!x) continue;
    const state = toState(d, x.status);
    flow.set('status:' + d.id, x.status);
    const key = JSON.stringify(state);
    if (!st.reg[d.id]) { st.reg[d.id] = await register(info, d, state); st.val[d.id] = key; st.on[d.id] = !!x.online; writeJson(STATE_FILE, st); continue; }
    if (!context.get('onl:' + d.id)) { context.set('onl:' + d.id, true); await online(st.reg[d.id], !!x.online); info.onlineGonderildi = new Date().toISOString(); }
    if (st.on[d.id] !== !!x.online) { await online(st.reg[d.id], !!x.online); st.on[d.id] = !!x.online; writeJson(STATE_FILE, st); }
    if (st.val[d.id] !== key) {
      const r = await report(st.reg[d.id], state);
      info.sonBildirim = { cihaz: d.name, ihost: r.status, yanit: JSON.stringify(r.json).slice(0, 160), zaman: new Date().toISOString() };
      st.val[d.id] = key; writeJson(STATE_FILE, st);
    }
  }
  info.sonSorgu = Date.now(); info.hata = null; info.authHata = false;
  node.status({ fill: 'green', shape: 'dot', text: 'OK ' + new Date().toLocaleTimeString('tr-TR') });
} catch (e) {
  info.hata = String(e.message || e).slice(0, 300); info.hataZaman = Date.now();
  if (e.auth) { info.authHata = true; info.authZaman = Date.now(); }
  node.status({ fill: 'red', shape: 'ring', text: info.hata.slice(0, 40) });
} finally {
  flow.set('info', info);
  context.set('busy', false);
}
return null;
`;
{
  const fn = add({ type: 'function', name: 'Smart Life → iHost', func: MAIN, outputs: 0, timeout: 0, noerr: 0, initialize: '', finalize: '', libs: LIBS, x: 420, wires: [] });
  add({ type: 'inject', name: '8 sn', props: [], repeat: '8', crontab: '', once: true, onceDelay: '12', topic: '', x: 150, wires: [[fn]] });
  row();
}

// 2) iHost servis adresi: POST /tuya/service  (iHost'tan gelen komutları Tuya'ya çevirir)
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'content-type': 'application/json' }, x: 640, wires: [] });
  const SERVICE = COMMON + String.raw`
const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '');
const okIp = /^(::ffff:)?(127\.0\.0\.1|192\.168\.1\.112)$|^::1$/.test(ip);
const dr = (msg.payload && msg.payload.directive) || {};
const h = dr.header || {}; const ver = h.version || '1';
const reply = (name, payload) => { msg.payload = { event: { header: { name, message_id: h.message_id || '', version: ver }, payload } }; return msg; };
const info = flow.get('info') || {};
if (!okIp) { info.reddedilenIstek = ip + ' ' + new Date().toISOString(); flow.set('info', info); msg.statusCode = 403; return reply('ErrorResponse', { type: 'INVALID_DIRECTIVE', description: 'forbidden' }); }
if (h.name !== 'UpdateDeviceStates') return reply('Response', {});
const ep = dr.endpoint || {};
const d = DEVICES.find((x) => third(x) === ep.third_serial_number);
if (!d) return reply('ErrorResponse', { type: 'ENDPOINT_UNREACHABLE', description: 'bilinmeyen cihaz' });
const s = (dr.payload && dr.payload.state) || {};
const cmds = [];
const cur = flow.get('status:' + d.id) || [];
let targetH = null;
if (d.kind === 'plug') {
  if (s.power) cmds.push({ code: 'switch_1', value: s.power.powerState === 'on' });
} else {
  const briVal = s.brightness ? num(s.brightness.brightness) : null;
  const bri = briVal !== null ? clamp(Math.round(briVal * 10), 10, 1000) : null;
  if (s.power) cmds.push({ code: 'switch_led', value: s.power.powerState === 'on' });
  if (s['color-rgb']) {
    const c = s['color-rgb'];
    const r0 = Math.max(0, num(c.red) || 0), g0 = Math.max(0, num(c.green) || 0), b0 = Math.max(0, num(c.blue) || 0);
    const mx = Math.max(r0, g0, b0), k = mx > 0 ? 255 / mx : 0;
    const x = rgb2hsv(r0 * k, g0 * k, b0 * k);
    const curHsv = getHsv(cur);
    const curV = curHsv ? num(curHsv.v) : null;
    const v = bri !== null ? bri : (curV !== null ? clamp(Math.round(curV), 10, 1000) : 1000);
    targetH = x.h;
    cmds.push({ code: 'work_mode', value: 'colour' }, { code: 'colour_data_v2', value: JSON.stringify({ h: x.h, s: x.s, v }) });
  }
  if (s['color-temperature']) { cmds.push({ code: 'work_mode', value: 'white' }, { code: 'temp_value_v2', value: clamp(Math.round(s['color-temperature'].colorTemperature * 10), 0, 1000) }); }
  if (bri !== null) {
    const colour = (cmds.find((c) => c.code === 'work_mode') || { value: sv(cur, 'work_mode') }).value === 'colour';
    if (colour && !s['color-rgb']) { const hsv = getHsv(cur) || { h: 0, s: 0, v: 1000 }; cmds.push({ code: 'colour_data_v2', value: JSON.stringify({ h: hsv.h, s: hsv.s, v: bri }) }); }
    else if (!colour) cmds.push({ code: 'bright_value_v2', value: bri });
  }
}
if (!cmds.length) return reply('UpdateDeviceStatesResponse', {});
try {
  const S = readJson(SESSION_FILE, null);
  if (!S) throw new Error('oturum yok');
  const seq = (context.get('seq:' + d.id) || 0) + 1;
  context.set('seq:' + d.id, seq);
  const r = await tuya(S, 'POST', '/v1.1/m/thing/' + d.id + '/commands', null, { commands: cmds });
  const sonKomut = { cihaz: d.name, komut: JSON.stringify(cmds).slice(0, 200), sonuc: JSON.stringify(r).slice(0, 60), zaman: new Date().toISOString() };
  info.sonKomut = sonKomut;
  flow.set('info', info);
  node.send([reply('UpdateDeviceStatesResponse', {}), { payload: 'hizli' }]);
  if (targetH !== null && !s['color-temperature'] && context.get('seq:' + d.id) === seq) {
    try {
      await new Promise((res) => setTimeout(res, 1500));
      if (context.get('seq:' + d.id) === seq) {
        const list = await tuyaDurum(S, d.id);
        const x = (list || []).find((i) => i.id === d.id);
        const stCur = x && x.status;
        const mode = sv(stCur, 'work_mode');
        const hsv = getHsv(stCur);
        const actualH = hsv ? num(hsv.h) : null;
        const sapma = actualH !== null ? hueFark(actualH, targetH) : Infinity;
        if ((mode !== 'colour' || sapma > 12) && context.get('seq:' + d.id) === seq) {
          const r2 = await tuya(S, 'POST', '/v1.1/m/thing/' + d.id + '/commands', null, { commands: cmds });
          sonKomut.tekrar = true;
          sonKomut.sonuc = JSON.stringify(r2).slice(0, 60);
          if (context.get('seq:' + d.id) === seq) {
            info.sonKomut = sonKomut;
            flow.set('info', info);
          }
        } else if (stCur && context.get('seq:' + d.id) === seq) {
          flow.set('status:' + d.id, stCur);
        }
      }
    } catch (e) {}
  }
  return null;
} catch (e) {
  info.sonKomut = { cihaz: d.name, hata: String(e.message || e).slice(0, 120), zaman: new Date().toISOString() }; flow.set('info', info);
  return reply('ErrorResponse', { type: 'ENDPOINT_UNREACHABLE', description: String(e.message || e).slice(0, 100) });
}
`;
  const fn = add({ type: 'function', name: 'servis yanıtı', outputs: 1, libs: LIBS, x: 420, wires: [[res]], func: SERVICE });
  add({ type: 'http in', name: 'POST /tuya/service', url: '/tuya/service', method: 'post', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
}

// 3) Durum: GET /tuya/durum
{
  const res = add({ type: 'http response', name: 'json', statusCode: '200', headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, x: 640, wires: [] });
  const fn = add({ type: 'function', name: 'durum', outputs: 1, libs: LIBS, x: 420, wires: [[res]],
    func: COMMON + `const st = readJson(STATE_FILE, {});\nmsg.payload = { oturumVar: fs.existsSync(SESSION_FILE), kayit: st.reg || {}, cevrimici: st.on || {}, info: flow.get('info') || {} };\nreturn msg;` });
  add({ type: 'http in', name: 'GET /tuya/durum', url: '/tuya/durum', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
}

// 4) Oturum yükleme: POST /tuya/api/oturum
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'content-type': 'application/json' }, x: 640, wires: [] });
  const fn = add({ type: 'function', name: 'oturumu kaydet', outputs: 1, libs: LIBS, x: 420, wires: [[res]],
    func: COMMON + `const b = msg.payload || {};\nif (typeof b !== 'object' || typeof b.access_token !== 'string' || typeof b.refresh_token !== 'string' || !/^https:\\/\\/apigw\\.tuya[a-z]+\\.com$/.test(String(b.endpoint||'')) || !(b.expire > 0)) { msg.statusCode = 400; msg.payload = { ok: false }; return msg; }\nwriteJson(SESSION_FILE, { uid: String(b.uid||''), endpoint: b.endpoint, access_token: b.access_token, refresh_token: b.refresh_token, expire: b.expire });\nconst info = flow.get('info') || {}; info.authHata = false; info.hata = null; flow.set('info', info);\nmsg.statusCode = 200; msg.payload = { ok: true };\nreturn msg;` });
  add({ type: 'http in', name: 'POST /tuya/api/oturum', url: '/tuya/api/oturum', method: 'post', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
}

const flowObj = { id: TAB, label: 'Smart Life Köprüsü', disabled: false, info: 'Smart Life (Tuya) bulutu ↔ iHost sanal cihazlar (Lambader, Annem Priz). Geri almak: bu sekmeyi sil + iHost\'tan sanal cihazları sil.', nodes, configs: [] };
writeFileSync(join(here, 'kopru-flow.json'), JSON.stringify(flowObj, null, 1));
console.log(`kopru-flow.json yazıldı: ${nodes.length} düğüm`);

