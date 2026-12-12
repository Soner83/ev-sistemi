// Xiaomi → iHost köprüsü — Node-RED akışını üretir (kopru-flow.json).
// Ayrı sekme. Ev Paneli akışına dokunmaz. iHost'a sadece Open API "thirdparty/event" ile erişir.
// Kullanım: node build-flow.mjs → kopru-flow.json  (POST /flow ile yüklenir; geri almak: DELETE /flow/<TAB>)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));

export const TAB = 'e1f424c481c90ca1'; // Node-RED'in verdiği sekme kimliği
// Köprüye alınan sensörler. Şimdilik sadece biri (test).
const SENSORS = [
  { did: 'lumi.158d00054309f1', name: 'Xiaomi Yemek Odası Penceresi', kind: 'contact', model: 'lumi.sensor_magnet.v2' },
  { did: 'lumi.158d00054309d8', name: 'Xiaomi Oturma Odası Penceresi', kind: 'contact', model: 'lumi.sensor_magnet.v2' },
  { did: 'lumi.158d00057319c1', name: 'Xiaomi Merdiven Hareket', kind: 'motion', model: 'lumi.sensor_motion.v2' },
  { did: 'lumi.158d0005732237', name: 'Xiaomi Üst Kat Hareket', kind: 'motion', model: 'lumi.sensor_motion.v2' },
  { did: 'lumi.158d0005731676', name: 'Xiaomi Kumanda', kind: 'button', model: 'lumi.sensor_switch.v2' },
];

let n = 0;
const id = () => 'xmk' + String(++n).padStart(13, '0');
const nodes = [];
let y = 60;
const add = (o) => { o.id ??= id(); o.z = TAB; o.y ??= y; nodes.push(o); return o.id; };
const row = () => (y += 80);
const LIBS = [{ var: 'crypto', module: 'crypto' }, { var: 'fs', module: 'fs' }, { var: 'https', module: 'https' }, { var: 'http', module: 'http' }];

// ---------------- ortak kod (her function düğümüne eklenir) ----------------
const COMMON = String.raw`
const DIR = '/data/xiaomi-kopru';
const SESSION_FILE = DIR + '/oturum.json';
const STATE_FILE = DIR + '/durum.json';
const IHOST_TOKEN_FILE = '/data/ev-paneli-token.txt';
const SERVICE_ADDR = 'http://192.168.1.112:1880/xiaomi/service';
const COUNTRY = 'sg';
const SENSORS = ${JSON.stringify(SENSORS)};
function readJson(f, d) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } }
function writeJson(f, o) {
  // Aynı içerik tekrar yazılmaz (eMMC aşınması); yazma geçici dosya + yeniden adlandırmayla atomik
  const s = JSON.stringify(o, null, 1);
  try { if (fs.readFileSync(f, 'utf8') === s) return; } catch (e) {}
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = f + '.tmp'; fs.writeFileSync(tmp, s); fs.renameSync(tmp, f);
}
function req(opts, body) {
  return new Promise((res, rej) => {
    const lib = opts.protocol === 'http:' ? http : https;
    const r = lib.request(opts, (resp) => { let d = ''; resp.setEncoding('utf8'); resp.on('data', (c) => d += c); resp.on('end', () => res({ status: resp.statusCode, body: d })); });
    r.setTimeout(8000, () => r.destroy(new Error('zaman aşımı')));
    r.on('error', rej); if (body) r.write(body); r.end();
  });
}
const b64 = (b) => Buffer.from(b).toString('base64');
const unb64 = (s) => Buffer.from(s, 'base64');
function rc4(keyB64, data) {
  const key = unb64(keyB64); const T = []; for (let i = 0; i < 256; i++) T[i] = i; let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + T[i] + key[i % key.length]) & 255; const t = T[i]; T[i] = T[j]; T[j] = t; }
  let i = 0; j = 0;
  const step = () => { i = (i + 1) & 255; j = (j + T[i]) & 255; const t = T[i]; T[i] = T[j]; T[j] = t; return T[(T[i] + T[j]) & 255]; };
  for (let k = 0; k < 1024; k++) step();
  const out = Buffer.alloc(data.length); for (let k = 0; k < data.length; k++) out[k] = data[k] ^ step();
  return out;
}
async function xiaomi(S, path, data) {
  const nb = Buffer.alloc(12); crypto.randomBytes(8).copy(nb); nb.writeUInt32BE(Math.floor(Date.now() / 60000), 8);
  const nonce = b64(nb);
  const sn = b64(crypto.createHash('sha256').update(Buffer.concat([unb64(S.ssecurity), unb64(nonce)])).digest());
  const sig = (p) => b64(crypto.createHash('sha1').update(['POST', path, ...Object.keys(p).map((k) => k + '=' + p[k]), sn].join('&')).digest());
  const p = { data: JSON.stringify(data) };
  p.rc4_hash__ = sig(p);
  for (const k of Object.keys(p)) p[k] = b64(rc4(sn, Buffer.from(p[k], 'utf8')));
  p.signature = sig(p); p.ssecurity = S.ssecurity; p._nonce = nonce;
  const body = Object.keys(p).map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(p[k])).join('&');
  const r = await req({ protocol: 'https:', hostname: COUNTRY + '.api.io.mi.com', path: '/app' + path, method: 'POST', headers: {
    'Accept-Encoding': 'identity', 'User-Agent': 'Android-7.1.1-1.0.0-ONEPLUS A3010-136-KQWERTYUIOPAS APP/xiaomi.smarthome APPV/62830',
    'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': Buffer.byteLength(body),
    'x-xiaomi-protocal-flag-cli': 'PROTOCAL-HTTP2', 'MIOT-ENCRYPT-ALGORITHM': 'ENCRYPT-RC4',
    Cookie: 'userId=' + S.userId + '; yetAnotherServiceToken=' + S.serviceToken + '; serviceToken=' + S.serviceToken + '; locale=en_GB; timezone=GMT+03:00; is_daylight=0; dst_offset=0; channel=MI_APP_STORE' } }, body);
  if (r.status === 401 || r.status === 403) { const e = new Error('xiaomi_auth'); e.auth = true; throw e; }
  if (r.status !== 200) throw new Error('Xiaomi HTTP ' + r.status);
  let j; try { j = JSON.parse(rc4(sn, unb64(r.body)).toString('utf8')); } catch (e) { const er = new Error('xiaomi_auth'); er.auth = true; throw er; }
  if (j.code !== 0) { const e = new Error('Xiaomi kod ' + j.code + ' ' + (j.message || '')); if (j.code === 3 || /auth/i.test(j.message || '')) e.auth = true; throw e; }
  return j.result;
}
async function ihost(event) {
  const tok = fs.readFileSync(IHOST_TOKEN_FILE, 'utf8').trim();
  const body = JSON.stringify({ event });
  const r = await req({ protocol: 'http:', hostname: '192.168.1.112', port: 80, path: '/open-api/v2/rest/thirdparty/event', method: 'POST',
    headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, body);
  let j; try { j = JSON.parse(r.body); } catch (e) { j = { raw: r.body.slice(0, 200) }; }
  return { status: r.status, json: j };
}
const third = (s) => 'xiaomi-' + s.did.replace(/^lumi\./, '');
const META = {
  contact: { cat: 'contactSensor', caps: [{ capability: 'contact', permission: '0100' }], st: (v) => ({ contact: { contact: v } }) },
  motion: { cat: 'motionSensor', caps: [{ capability: 'motion', permission: '0110' }], st: (v) => ({ motion: { motion: v } }) },
  button: { cat: 'button', caps: [{ capability: 'press', permission: '1100' }], st: (v) => ({ press: { press: v } }) },
  illum: { cat: 'sensor', caps: [{ capability: 'illumination', permission: '0100', settings: { illuminationRange: { permission: '01', type: 'numeric', min: 0, max: 160000 } } }], st: (v) => ({ illumination: { illumination: v } }) },
  alarm: { cat: 'sensor', caps: [{ capability: 'detect', permission: '0110' }], st: (v) => ({ detect: { detected: v } }) },
  sw: { cat: 'switch', caps: [{ capability: 'power', permission: '1100' }], st: (v) => ({ power: { powerState: v ? 'on' : 'off' } }) },
  vac: { cat: 'switch', caps: [{ capability: 'power', permission: '1100' }, { capability: 'battery', permission: '0100' }],
    st: (v) => ({ power: { powerState: v && v.on ? 'on' : 'off' }, battery: { battery: Math.max(0, Math.min(100, Number(v && v.bat) || 0)) } }) },
};
// Robot süpürgeler (MIoT bulut). Aç = süpürmeye başla, kapat = şarja dön. st/bat = [siid,piid], start/dock = [siid,aiid].
// p = okunacak özellikler [siid,piid]; a = komutlar [siid,aiid]; durumAd = durum kodu → Türkçe; calisan/duran/sarjda = durum kodları.
const VACS = [
  { key: 'vac:ust', kind: 'vac', kisa: 'ust', did: '1171638380', model: 'xiaomi.vacuum.ov51gl', name: 'XIAOMI ÜST KAT SÜPÜRGE', baslik: 'ÜST KAT SÜPÜRGE', t3: 'xiaomi-vacuum-1171638380',
    p: { durum: [2, 2], pil: [3, 1], mod: [2, 9], sure: [2, 7], ilerleme: [2, 89], filtre: [14, 1], firca: [12, 1], hata: [2, 66] }, sureSn: true,
    a: { baslat: [2, 1], duraklat: [2, 7], devam: [2, 8], sarj: [2, 3], bul: [6, 1] },
    on: [4, 7, 8, 10, 12, 16, 17, 22], duran: [5, 18, 19, 20], sarjda: [2, 3, 9], donen: [6, 13, 21, 24],
    durumAd: { 1: 'Boşta', 2: 'Şarj oluyor', 3: 'Şarj oluyor', 4: 'Süpürüyor', 5: 'Duraklatıldı', 6: 'Şarja dönüyor', 7: 'Paspas yıkamaya gidiyor', 8: 'Uzaktan kumanda', 9: 'Şarj Dolu', 10: 'Harita çıkarıyor', 11: 'Güncelleniyor', 12: 'İstasyon çalışıyor', 13: 'Şarja dönüyor', 14: 'İstasyon çalışıyor', 15: 'Hata', 16: 'Süpürüp siliyor', 17: 'Siliyor', 18: 'Harita duraklatıldı', 19: 'Dönüş duraklatıldı', 20: 'Yıkama duraklatıldı', 21: 'Şarja dönüyor', 22: 'İstasyon yardımı', 23: 'İstasyon yardımı bitti', 24: 'Şarja dönüyor' } },
  { key: 'vac:alt', kind: 'vac', kisa: 'alt', did: '375902119', model: 'zhimi.vacuum.xa2', name: 'XIAOMI ALT KAT SÜPÜRGE', baslik: 'ALT KAT SÜPÜRGE', t3: 'xiaomi-vacuum-375902119',
    p: { durum: [2, 1], pil: [3, 1], mod: [2, 4], sure: [2, 11], filtre: [8, 1], firca: [9, 2], hata: [2, 2] }, sureSn: true, // 2/11 belgede dakika ama cihaz saniye veriyor (1355 = ~23 dk, 2026-12-03 ölçüldü)
    a: { baslat: [2, 1], duraklat: [2, 5], devam: [7, 12], sarj: [3, 1], bul: [7, 3] },
    on: [4], duran: [3, 11], sarjda: [6, 9], donen: [5],
    durumAd: { 1: 'Uykuda', 2: 'Boşta', 3: 'Duraklatıldı', 4: 'Süpürüyor', 5: 'Şarja dönüyor', 6: 'Şarj oluyor', 7: 'Hata', 8: 'Uzaktan kumanda', 9: 'Şarj Dolu', 10: 'Kapalı', 11: 'Dönüş duraklatıldı' },
    hataAd: { 1: 'Pil zayıf, şarj arıyor', 2: 'Pil bitti', 3: 'Tekerlek sıkıştı', 4: 'Çarpma sensörü', 6: 'Lazer hatası', 8: 'Sensör kirli', 9: 'Ana fırça sıkıştı', 10: 'Yan fırça sıkıştı', 11: 'Fan hatası', 12: 'Lazer kapağı', 13: 'Toz haznesi dolu', 14: 'Toz haznesi takılı değil', 15: 'Hazne dolu/yok', 16: 'Sıkıştı', 17: 'Yerden kaldırıldı', 19: 'Su haznesi boş', 20: 'Hedefe ulaşamıyor', 22: 'Düşme sensörü', 24: 'Şarj istasyonu bulunamadı', 27: 'Lazer hatası', 28: 'Şarj istasyonu hatası', 29: 'Şarj hatası' } },
];
const MODLAR = { 1: 'Sessiz', 2: 'Normal', 3: 'Güçlü', 4: 'Maks' };
const VAC_KOMUT = ['baslat', 'duraklat', 'devam', 'sarj', 'bul'];
async function vacKomut(S, v, komut, deger) {
  let r;
  if (komut === 'mod') {
    const m = Number(deger); if (!MODLAR[m]) throw new Error('geçersiz mod');
    r = await xiaomi(S, '/miotspec/prop/set', { params: [{ did: v.did, siid: v.p.mod[0], piid: v.p.mod[1], value: m }] });
    const x = Array.isArray(r) ? r[0] : r;
    if (!x || (x.code !== undefined && x.code !== 0)) throw new Error('mod ayarı kod ' + (x && x.code));
    return r;
  }
  if (!VAC_KOMUT.includes(komut)) throw new Error('geçersiz komut');
  const a = v.a[komut];
  r = await xiaomi(S, '/miotspec/action', { params: { did: v.did, siid: a[0], aiid: a[1], in: [] } });
  if (!r || (r.code !== undefined && r.code !== 0)) throw new Error('süpürge komutu kod ' + (r && r.code));
  return r;
}
const vacAction = (S, v, on) => vacKomut(S, v, on ? 'baslat' : 'sarj');
// Ham değerlerden kart için özet (gizli bilgi yok)
function vacOzet(v, raw) {
  const d = raw.durum == null ? null : Number(raw.durum);
  let hata = null;
  if (v.hataAd) { const h = Number(raw.hata) || 0; if (h) hata = v.hataAd[h] || ('Hata ' + h); }
  else { try { const f = (JSON.parse(raw.hata || '{}').fault || []).filter((x) => x); if (f.length) hata = 'Hata ' + f.join(','); } catch (e) {} }
  if (d === 15 && v.kisa === 'ust' && !hata) hata = 'Hata';
  if (d === 7 && v.kisa === 'alt' && !hata) hata = 'Hata';
  const sure = raw.sure == null ? null : Math.round(v.sureSn ? Number(raw.sure) / 60 : Number(raw.sure));
  return { kisa: v.kisa, baslik: v.baslik, durumKod: d, durum: d == null ? 'Bilinmiyor' : (v.durumAd[d] || ('Durum ' + d)),
    calisiyor: d != null && v.on.includes(d), duraklatildi: d != null && v.duran.includes(d), sarjda: d != null && v.sarjda.includes(d), donuyor: d != null && v.donen.includes(d),
    pil: raw.pil == null ? null : Number(raw.pil), mod: raw.mod == null ? null : Number(raw.mod), sureDk: sure,
    ilerleme: raw.ilerleme == null ? null : Number(raw.ilerleme), filtre: raw.filtre == null ? null : Number(raw.filtre), firca: raw.firca == null ? null : Number(raw.firca), hata };
}
const toState = (s, v) => META[s.kind].st(v);
const BUTTON_MAP = { 'event.click': 'singlePress', 'event.double_click': 'doublePress', 'event.long_click_press': 'longPress' };
const HUB = { did: '374407429', model: 'lumi.gateway.mieu01' };
const HUB_EPS = [
  { key: 'hub:illum', kind: 'illum', name: 'Xiaomi Hub Işık Seviyesi', t3: 'xiaomi-hub-374407429-isik' },
  { key: 'hub:alarm', kind: 'alarm', name: 'Xiaomi Alarm Kurulu', t3: 'xiaomi-hub-374407429-alarm' },
  { key: 'hub:sw', kind: 'sw', name: 'Xiaomi Alarm', t3: 'xiaomi-hub-374407429-alarm-anahtar' },
  { key: 'hub:lamp', kind: 'sw', name: 'Xiaomi Hub Lambası', t3: 'xiaomi-hub-374407429-lamba' },
];
// Hub lambası: set_rgb [parlaklık<<24 | renk]; 0 = kapalı. Açarken hub'ın kayıtlı gece lambası rengi kullanılır.
const LAMP_DEFAULT = (100 << 24) | 0xfffefb;
async function lampSet(S, on) {
  let rgb = 0;
  if (on) {
    const nl = await xiaomi(S, '/home/rpc/' + HUB.did, { method: 'get_night_light_rgb', params: [] }).catch(() => null);
    rgb = Array.isArray(nl) && (Number(nl[0]) >>> 24) > 0 ? Number(nl[0]) : LAMP_DEFAULT;
  }
  return xiaomi(S, '/home/rpc/' + HUB.did, { method: 'set_rgb', params: [rgb] });
}
// Gece lambası: 18:00-07:00 arası hareket → lamba yanar; son hareketten 3 dk sonra (hareket bittikten ~2 dk sonra) söner.
const GECE = { bas: 18, bit: 7, sondurSn: 180 };
async function register(info, t3, name, kind, model, v0) {
  const ep = { third_serial_number: t3, name, display_category: META[kind].cat, capabilities: META[kind].caps, state: META[kind].st(v0),
    manufacturer: 'Xiaomi', model, firmware_version: '1.0.0', service_address: SERVICE_ADDR, tags: { kaynak: 'xiaomi-kopru' } };
  const r = await ihost({ header: { name: 'DiscoveryRequest', message_id: crypto.randomUUID(), version: '2' }, payload: { endpoints: [ep] } });
  const sn = r.json && r.json.payload && r.json.payload.endpoints && r.json.payload.endpoints[0] && r.json.payload.endpoints[0].serial_number;
  info.kayitYaniti = name + ': ' + JSON.stringify(r.json).slice(0, 300);
  if (!sn) throw new Error('iHost kayıt başarısız (' + name + '): HTTP ' + r.status + ' ' + JSON.stringify(r.json).slice(0, 200));
  return { serial_number: sn, third_serial_number: t3 };
}
async function report(reg, state) {
  return ihost({ header: { name: 'DeviceStatesChangeReport', message_id: crypto.randomUUID(), version: '2' }, endpoint: reg, payload: { state } });
}
`;

// ---------------- 1) Ana döngü: 3 sn'de bir ----------------
const MAIN = COMMON + String.raw`
if (context.get('busy')) return null;
context.set('busy', true);
const st = readJson(STATE_FILE, { reg: {}, last: {}, val: {} });
const info = flow.get('info') || {};
try {
  const S = readJson(SESSION_FILE, null);
  if (!S || !S.ssecurity) { node.status({ fill: 'yellow', shape: 'ring', text: 'Xiaomi oturumu yok' }); info.hata = 'oturum yok'; return null; }
  if (info.authHata && Date.now() - (info.authZaman || 0) < 10 * 60000) { node.status({ fill: 'red', shape: 'ring', text: 'Xiaomi girişi gerekli' }); return null; }
  const now = Math.floor(Date.now() / 1000);
  for (const s of SENSORS) {
    const t3 = third(s);
    // Kayıt (ilk kez): son olaydan başlangıç durumunu al
    if (!st.reg[s.did]) {
      const hist = await xiaomi(S, '/user/get_user_device_data', { did: s.did, key: 'device_log', type: 'prop', time_start: now - 90 * 86400, time_end: now, limit: 1 }) || [];
      const lastEv = hist[0] ? String(hist[0].value) : '';
      const v0 = s.kind === 'contact' ? /event\.open/.test(lastEv) : s.kind === 'button' ? 'singlePress' : false;
      st.reg[s.did] = await register(info, t3, s.name, s.kind, s.model, v0);
      st.last[s.did] = hist[0] ? hist[0].time : now; st.val[s.did] = v0;
      writeJson(STATE_FILE, st);
      continue;
    }
    // Yeni olayları oku
    const evs = (await xiaomi(S, '/user/get_user_device_data', { did: s.did, key: 'device_log', type: 'prop', time_start: Math.max(st.last[s.did] || 0, now - 600), time_end: now + 60, limit: 10 }) || [])
      .filter((e) => e.time > (st.last[s.did] || 0)).sort((a, b) => a.time - b.time);
    for (const e of evs) {
      const val = String(e.value);
      let v = null;
      if (s.kind === 'contact') { if (/event\.open/.test(val)) v = true; else if (/event\.close/.test(val)) v = false; }
      else if (s.kind === 'button') { const m = val.match(/event\.[a-z_]+/); v = m ? (BUTTON_MAP[m[0]] || null) : null; }
      else if (/event\.motion/.test(val)) { v = true; st.mt = st.mt || {}; st.mt[s.did] = e.time; }
      st.last[s.did] = e.time;
      if (v === null || (s.kind !== 'button' && v === st.val[s.did])) continue;
      const r = await ihost({ header: { name: 'DeviceStatesChangeReport', message_id: crypto.randomUUID(), version: '2' },
        endpoint: st.reg[s.did], payload: { state: toState(s, v) } });
      info.sonBildirim = { sensor: s.name, deger: v, olay: e.time, gecikme: Math.floor(Date.now() / 1000) - e.time, ihost: r.status, yanit: JSON.stringify(r.json).slice(0, 200) };
      st.val[s.did] = v;
    }
    // Hareket: 120 sn yeni hareket yoksa "hareket yok" bildir (Mi Home'daki gibi)
    if (s.kind === 'motion' && st.val[s.did] === true && now - ((st.mt || {})[s.did] || 0) >= 120) {
      const r = await ihost({ header: { name: 'DeviceStatesChangeReport', message_id: crypto.randomUUID(), version: '2' },
        endpoint: st.reg[s.did], payload: { state: toState(s, false) } });
      info.sonBildirim = { sensor: s.name, deger: false, ihost: r.status };
      st.val[s.did] = false; writeJson(STATE_FILE, st);
    }
    if (evs.length) writeJson(STATE_FILE, st);
  }
  // Hub: ışık seviyesi + alarm kurulu mu (~12 sn'de bir, salt okunur get_prop)
  const tick = (context.get('tick') || 0) + 1; context.set('tick', tick);
  if (tick % 4 === 1) {
    const hp = await xiaomi(S, '/home/rpc/' + HUB.did, { method: 'get_prop', params: ['illumination', 'rgb', 'arming'] });
    const res = Array.isArray(hp) ? hp : [];
    const vals = { 'hub:illum': Number(res[0]) || 0, 'hub:alarm': !!res[2] && res[2] !== 'off', 'hub:sw': !!res[2] && res[2] !== 'off', 'hub:lamp': (Number(res[1]) >>> 24) > 0 };
    info.hub = { isik: vals['hub:illum'], alarm: res[2], lamba: vals['hub:lamp'] };
    for (const h of HUB_EPS) {
      const v = vals[h.key];
      if (!st.reg[h.key]) { st.reg[h.key] = await register(info, h.t3, h.name, h.kind, HUB.model, v); st.val[h.key] = v; writeJson(STATE_FILE, st); continue; }
      const old = st.val[h.key];
      const changed = h.kind === 'illum' ? Math.abs(v - (old || 0)) >= Math.max(20, (old || 0) * 0.2) : v !== old;
      if (!changed) continue;
      const r = await report(st.reg[h.key], toState(h, v));
      info.sonBildirim = { sensor: h.name, deger: v, ihost: r.status, yanit: JSON.stringify(r.json).slice(0, 200) }; if (h.key === 'hub:alarm') { try { const ag = JSON.stringify({ metin: v ? 'Alarm kuruldu.' : 'Alarm iptal edildi.', hedef: 'hepsi' }); const aq = http.request({ hostname: '127.0.0.1', port: 1880, path: '/anons/api/gonder', method: 'POST', timeout: 20000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(ag) } }, (ar) => ar.resume()); aq.on('error', () => {}); aq.on('timeout', () => aq.destroy()); aq.end(ag); } catch (e) {} } // alarm kuruldu/iptal anonsu (2026-12-12)
      st.val[h.key] = v; writeJson(STATE_FILE, st);
    }
  }
  // Süpürgeler (~6 sn'de bir, çalışırken 3 sn'de bir; komuttan hemen sonra da). Salt okunur prop/get, sonuç karta önbellek olarak verilir.
  if (tick % 2 === 0 || flow.get('vacHemen') || Object.values(flow.get('vac') || {}).some((o) => o && (o.calisiyor || o.duraklatildi || o.donuyor))) {
    flow.set('vacHemen', false);
    const params = [];
    for (const v of VACS) for (const k of Object.keys(v.p)) params.push({ did: v.did, siid: v.p[k][0], piid: v.p[k][1] });
    const res = await xiaomi(S, '/miotspec/prop/get', { params }) || [];
    const get = (did, sp) => { const x = res.find((r) => r.did === did && r.siid === sp[0] && r.piid === sp[1] && r.code === 0); return x ? x.value : null; };
    info.supurge = {};
    st.vh = st.vh || {};
    const kart = flow.get('vac') || {};
    for (const v of VACS) {
      const raw = {}; for (const k of Object.keys(v.p)) raw[k] = get(v.did, v.p[k]);
      const durum = raw.durum, bat = raw.pil;
      info.supurge[v.key] = { durum, pil: bat };
      if (durum === null) continue;
      kart[v.kisa] = Object.assign(vacOzet(v, raw), { zaman: Date.now() });
      flow.set('vac', kart);
      // Temizlik başladı/bitti takibi (harita: temizlenen yerler bitişten 3 saat sonrasına kadar gösterilir)
      {
        const o = kart[v.kisa], aktif = !!(o.calisiyor || o.duraklatildi || o.donuyor);
        const tz = flow.get('temiz') || st.temiz || {}; const t = tz[v.kisa] || (tz[v.kisa] = {});
        let degisti = false;
        if (aktif && !t.aktif) { t.aktif = true; t.bas = Date.now(); t.bitis = null; degisti = true; const ty = flow.get('temizYol') || {}; ty[v.kisa] = []; flow.set('temizYol', ty); }
        else if (!aktif && t.aktif) { t.aktif = false; t.bitis = Date.now(); degisti = true; }
        if (o.sureDk != null && (aktif || t.sureDk == null)) t.sureDk = o.sureDk;
        flow.set('temiz', tz);
        if (degisti) { st.temiz = tz; writeJson(STATE_FILE, st); }
      }
      let val = { on: v.on.includes(Number(durum)), bat: bat === null ? ((st.val[v.key] || {}).bat || 0) : Number(bat) };
      // Komuttan sonra 90 sn boyunca eski durum gelirse iHost'taki yeni durumu bozma
      const hold = st.vh[v.key];
      if (hold && now < hold.until && val.on !== hold.on) val = { on: hold.on, bat: val.bat };
      else if (hold) delete st.vh[v.key];
      if (!st.reg[v.key]) { st.reg[v.key] = await register(info, v.t3, v.name, 'vac', v.model, val); st.val[v.key] = val; writeJson(STATE_FILE, st); continue; }
      const old = st.val[v.key] || {};
      if (old.on === val.on && old.bat === val.bat) continue;
      const r = await report(st.reg[v.key], toState(v, val));
      info.sonBildirim = { sensor: v.name, deger: val, ihost: r.status, yanit: JSON.stringify(r.json).slice(0, 200) };
      st.val[v.key] = val; writeJson(STATE_FILE, st);
    }
  }
  // Gece lambası otomasyonu (Türkiye saati, UTC+3)
  if (st.reg['hub:lamp']) {
    const saat = (new Date().getUTCHours() + 3) % 24;
    const gece = saat >= GECE.bas || saat < GECE.bit;
    const sonHareket = Math.max(0, ...SENSORS.filter((s) => s.kind === 'motion').map((s) => (st.mt || {})[s.did] || 0));
    const gl = st.gl = st.gl || {};
    const acik = !!st.val['hub:lamp'];
    let degisti = false;
    if (!acik && gl.otomatik) { gl.otomatik = false; degisti = true; } // elle kapatılmış
    let yeni = null;
    if (gece && sonHareket > (gl.sonHareket || 0) && now - sonHareket < GECE.sondurSn) {
      gl.sonHareket = sonHareket; degisti = true;
      if (!acik) { yeni = true; gl.otomatik = true; }
    } else if (gl.otomatik && acik && (!gece || now - sonHareket >= GECE.sondurSn)) {
      yeni = false; gl.otomatik = false;
    }
    if (yeni !== null) {
      await lampSet(S, yeni);
      st.val['hub:lamp'] = yeni;
      const r = await report(st.reg['hub:lamp'], toState({ kind: 'sw' }, yeni));
      info.geceLambasi = { deger: yeni, zaman: new Date().toISOString(), ihost: r.status };
      degisti = true;
    }
    if (degisti) writeJson(STATE_FILE, st);
  }
  if (info.cevrimdisi) {
    for (const s of SENSORS) if (st.reg[s.did]) await ihost({ header: { name: 'DeviceOnlineChangeReport', message_id: crypto.randomUUID(), version: '2' }, endpoint: st.reg[s.did], payload: { online: true } });
    info.cevrimdisi = false;
  }
  info.sonSorgu = Date.now(); info.hata = null; info.hataSayisi = 0; info.authHata = false;
  node.status({ fill: 'green', shape: 'dot', text: 'OK ' + new Date().toLocaleTimeString('tr-TR') });
} catch (e) {
  info.hata = String(e.message || e).slice(0, 300); info.hataZaman = Date.now(); info.hataSayisi = (info.hataSayisi || 0) + 1;
  if (e.auth) { info.authHata = true; info.authZaman = Date.now(); }
  node.status({ fill: 'red', shape: 'ring', text: info.hata.slice(0, 40) });
  // 2 dk boyunca hata → iHost'ta çevrimdışı göster
  if (!info.cevrimdisi && info.hataSayisi >= 40) {
    try { for (const s of SENSORS) if (st.reg[s.did]) await ihost({ header: { name: 'DeviceOnlineChangeReport', message_id: crypto.randomUUID(), version: '2' }, endpoint: st.reg[s.did], payload: { online: false } }); info.cevrimdisi = true; } catch (e2) {}
  }
} finally {
  flow.set('info', info);
  context.set('busy', false);
}
return null;
`;
{
  const fn = add({ type: 'function', name: 'Xiaomi → iHost', func: MAIN, outputs: 0, timeout: 0, noerr: 0, initialize: '', finalize: '', libs: LIBS, x: 420, wires: [] });
  add({ type: 'inject', name: '3 sn', props: [], repeat: '3', crontab: '', once: true, onceDelay: '10', topic: '', x: 150, wires: [[fn]] });
  row();
}

// ---------------- 2) iHost servis adresi: POST /xiaomi/service ----------------
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'content-type': 'application/json' }, x: 640, wires: [] });
  const SERVICE = COMMON + String.raw`
// Yalnızca iHost'un kendisinden (aynı cihaz) gelen istekleri kabul et
const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '');
const okIp = /^(::ffff:)?(127\.0\.0\.1|192\.168\.1\.112)$|^::1$/.test(ip);
const d = (msg.payload && msg.payload.directive) || {};
const h = d.header || {}; const ver = h.version || '1';
const reply = (name, payload) => { msg.payload = { event: { header: { name, message_id: h.message_id || '', version: ver }, payload } }; return msg; };
const info = flow.get('info') || {};
if (!okIp) { info.reddedilenIstek = ip + ' ' + new Date().toISOString(); flow.set('info', info); msg.statusCode = 403; return reply('ErrorResponse', { type: 'INVALID_DIRECTIVE', description: 'forbidden' }); }
if (h.name !== 'UpdateDeviceStates') return reply('Response', {});
const ep = d.endpoint || {};
const ps = d.payload && d.payload.state && d.payload.state.power && d.payload.state.power.powerState;
const vac = VACS.find((x) => x.t3 === ep.third_serial_number);
if (vac) {
  if (ps !== 'on' && ps !== 'off') return reply('ErrorResponse', { type: 'INVALID_DIRECTIVE', description: 'powerState' });
  const komut = vac.name + (ps === 'on' ? ' süpür' : ' şarja dön');
  try {
    const S = readJson(SESSION_FILE, null);
    if (!S) throw new Error('oturum yok');
    const r = await vacAction(S, vac, ps === 'on');
    const st = readJson(STATE_FILE, { reg: {}, last: {}, val: {} });
    st.vh = st.vh || {}; st.vh[vac.key] = { on: ps === 'on', until: Math.floor(Date.now() / 1000) + 90 };
    st.val[vac.key] = Object.assign({}, st.val[vac.key] || {}, { on: ps === 'on' }); writeJson(STATE_FILE, st);
    flow.set('vacHemen', true);
    info.sonKomut = { komut, sonuc: JSON.stringify(r).slice(0, 80), zaman: new Date().toISOString() }; flow.set('info', info);
    return reply('UpdateDeviceStatesResponse', {});
  } catch (e) {
    info.sonKomut = { komut, hata: String(e.message || e).slice(0, 120), zaman: new Date().toISOString() }; flow.set('info', info);
    return reply('ErrorResponse', { type: 'ENDPOINT_UNREACHABLE', description: String(e.message || e).slice(0, 100) });
  }
}
const sw = HUB_EPS.find((x) => x.kind === 'sw' && x.t3 === ep.third_serial_number);
if (!sw) return reply('ErrorResponse', { type: 'NOT_SUPPORTED_IN_CURRENT_MODE', description: 'salt okunur cihaz' });
if (ps !== 'on' && ps !== 'off') return reply('ErrorResponse', { type: 'INVALID_DIRECTIVE', description: 'powerState' });
let komut = sw.key === 'hub:lamp' ? 'set_rgb ' + ps : 'set_arming ' + ps;
try {
  const S = readJson(SESSION_FILE, null);
  if (!S) throw new Error('oturum yok');
  let r;
  if (sw.key === 'hub:lamp') {
    r = await lampSet(S, ps === 'on');
  } else {
    r = await xiaomi(S, '/home/rpc/' + HUB.did, { method: 'set_arming', params: [ps] });
  }
  const st = readJson(STATE_FILE, { reg: {}, last: {}, val: {} });
  st.val[sw.key] = ps === 'on'; writeJson(STATE_FILE, st);
  info.sonKomut = { komut, sonuc: JSON.stringify(r).slice(0, 80), zaman: new Date().toISOString() }; flow.set('info', info);
  return reply('UpdateDeviceStatesResponse', {});
} catch (e) {
  info.sonKomut = { komut, hata: String(e.message || e).slice(0, 120), zaman: new Date().toISOString() }; flow.set('info', info);
  return reply('ErrorResponse', { type: 'ENDPOINT_UNREACHABLE', description: String(e.message || e).slice(0, 100) });
}
`;
  const fn = add({ type: 'function', name: 'servis yanıtı', outputs: 1, libs: LIBS, x: 420, wires: [[res]], func: SERVICE });
  add({ type: 'http in', name: 'POST /xiaomi/service', url: '/xiaomi/service', method: 'post', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
}

// ---------------- 3) Durum: GET /xiaomi/durum (gizli bilgi yok) ----------------
{
  const res = add({ type: 'http response', name: 'json', statusCode: '200', headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, x: 640, wires: [] });
  const fn = add({ type: 'function', name: 'durum', outputs: 1, libs: LIBS, x: 420, wires: [[res]],
    func: COMMON + `const st = readJson(STATE_FILE, {});\nmsg.payload = { oturumVar: fs.existsSync(SESSION_FILE), kayit: st.reg || {}, deger: st.val || {}, sonOlay: st.last || {}, info: flow.get('info') || {} };\nreturn msg;` });
  add({ type: 'http in', name: 'GET /xiaomi/durum', url: '/xiaomi/durum', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
}

// ---------------- 4) Oturum yükleme: POST /xiaomi/api/oturum ----------------
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'content-type': 'application/json' }, x: 640, wires: [] });
  const fn = add({ type: 'function', name: 'oturumu kaydet', outputs: 1, libs: LIBS, x: 420, wires: [[res]],
    func: COMMON + `const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '');\nif (!/^(::ffff:)?(127\\.0\\.0\\.1|192\\.168\\.1\\.\\d{1,3})$|^::1$/.test(ip)) { msg.statusCode = 403; msg.payload = { ok: false }; return msg; }\nconst b = msg.payload || {};\nif (typeof b !== 'object' || !/^\\d+$/.test(String(b.userId||'')) || typeof b.ssecurity !== 'string' || typeof b.serviceToken !== 'string' || b.ssecurity.length > 200 || b.serviceToken.length > 2000) { msg.statusCode = 400; msg.payload = { ok: false }; return msg; }\nwriteJson(SESSION_FILE, { userId: String(b.userId), ssecurity: b.ssecurity, serviceToken: b.serviceToken });\nconst info = flow.get('info') || {}; info.authHata = false; info.hata = null; flow.set('info', info);\nmsg.statusCode = 200; msg.payload = { ok: true };\nreturn msg;` });
  add({ type: 'http in', name: 'POST /xiaomi/api/oturum', url: '/xiaomi/api/oturum', method: 'post', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
}

// ---------------- 5) Süpürge kartı: GET /xiaomi/supurge?d=ust|alt (iHost Cast UI kartı) ----------------
{
  const html = readFileSync(join(here, 'supurge.html'), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 640, wires: [] });
  const fn = add({ type: 'function', name: 'süpürge sayfası', outputs: 1, x: 420, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /xiaomi/supurge', url: '/xiaomi/supurge', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
  // 2026-12-09: harita kartlarında süpürge haritası yerine kat planı resimleri (kat-plani: ust/alt-kat.png 800 px, dışı şeffaf; kaynak *.jpg)
  const b64 = (k) => readFileSync(join(here, 'kat-plani', k + '-kat.png')).toString('base64');
  const res2 = add({ id: 'xmkplan000000001', type: 'http response', name: 'jpg', statusCode: '', headers: {}, x: 640, wires: [] });
  const fn2 = add({ id: 'xmkplan000000002', type: 'function', name: 'kat planı resmi', outputs: 1, x: 420, wires: [[res2]],
    func: 'const R = { ust: ' + JSON.stringify(b64('ust')) + ', alt: ' + JSON.stringify(b64('alt')) + ' };\n' +
      "const k = msg.req.params.kat === 'alt' ? 'alt' : 'ust';\nmsg.statusCode = 200; msg.headers = { 'content-type': 'image/png', 'cache-control': 'max-age=3600' };\nmsg.payload = Buffer.from(R[k], 'base64');\nreturn msg;" });
  add({ id: 'xmkplan000000003', type: 'http in', name: 'GET /xiaomi/plan/:kat', url: '/xiaomi/plan/:kat', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[fn2]] });
  row();
}
// ---------------- 6) Süpürge durumu: GET /xiaomi/api/supurge (önbellekten, gizli bilgi yok) ----------------
{
  const res = add({ type: 'http response', name: 'json', statusCode: '200', headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, x: 640, wires: [] });
  const fn = add({ type: 'function', name: 'süpürge durumu', outputs: 1, libs: LIBS, x: 420, wires: [[res]],
    func: COMMON + `const k = flow.get('vac') || {}; const info = flow.get('info') || {};\nconst tz = flow.get('temiz') || {}; const k2 = {}; for (const a of Object.keys(k)) { const t = tz[a] || {}; k2[a] = Object.assign({}, k[a], { sonBas: t.bas || null, sonBitis: t.bitis || null, sonSureDk: t.sureDk != null ? t.sureDk : null }); }\nmsg.payload = { ok: true, modlar: MODLAR, supurge: k2, hata: info.authHata ? 'Xiaomi girişi gerekli' : null };\nreturn msg;` });
  add({ type: 'http in', name: 'GET /xiaomi/api/supurge', url: '/xiaomi/api/supurge', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
}
// ---------------- 7) Süpürge komutu: POST /xiaomi/api/supurge {d, komut, deger} (yalnız ev ağı) ----------------
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'content-type': 'application/json' }, x: 640, wires: [] });
  const KOMUT = COMMON + String.raw`
const ip = String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '');
if (!/^(::ffff:)?(127\.0\.0\.1|192\.168\.1\.\d{1,3})$|^::1$/.test(ip)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'izin yok' }; return msg; }
const b = msg.payload || {};
const v = VACS.find((x) => x.kisa === b.d);
if (!v || !(VAC_KOMUT.includes(b.komut) || b.komut === 'mod')) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'geçersiz istek' }; return msg; }
const info = flow.get('info') || {};
try {
  const S = readJson(SESSION_FILE, null);
  if (!S) throw new Error('oturum yok');
  await vacKomut(S, v, b.komut, b.deger);
  // iHost anahtarını da eşle: süpür/devam = açık, duraklat/şarja dön = kapalı
  const yeni = { baslat: true, devam: true, duraklat: false, sarj: false }[b.komut];
  const st = readJson(STATE_FILE, { reg: {}, last: {}, val: {} });
  if (yeni !== undefined && st.reg[v.key]) {
    st.vh = st.vh || {}; st.vh[v.key] = { on: yeni, until: Math.floor(Date.now() / 1000) + 90 };
    const val = Object.assign({ bat: 0 }, st.val[v.key] || {}, { on: yeni });
    await report(st.reg[v.key], toState(v, val)).catch(() => null);
    st.val[v.key] = val; writeJson(STATE_FILE, st);
  }
  flow.set('vacHemen', true);
  info.sonKomut = { komut: v.baslik + ' ' + b.komut + (b.komut === 'mod' ? ' ' + b.deger : ''), zaman: new Date().toISOString() }; flow.set('info', info);
  msg.statusCode = 200; msg.payload = { ok: true };
} catch (e) {
  info.sonKomut = { komut: v.baslik + ' ' + b.komut, hata: String(e.message || e).slice(0, 120), zaman: new Date().toISOString() }; flow.set('info', info);
  msg.statusCode = 502; msg.payload = { ok: false, hata: String(e.message || e).slice(0, 100) };
}
return msg;
`;
  const fn = add({ type: 'function', name: 'süpürge komutu', outputs: 1, libs: LIBS, x: 420, wires: [[res]], func: KOMUT });
  add({ type: 'http in', name: 'POST /xiaomi/api/supurge', url: '/xiaomi/api/supurge', method: 'post', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
}
// ---------------- 7b) Süpürge haritası: GET /xiaomi/api/supurge/harita?d=ust (yalnız Üst Kat; salt okunur) ----------------
// Harita adı MIoT 10/1 → /v2/home/get_interim_file_url_pro → indirilen {version:2,data} AES-128-CBC çözülür
// (anahtar = MD5(AES-CBC(model son 16, pad(model16 + did)))), zlib → JSON. Piksel: 0 boş, 255 duvar, diğerleri oda no.
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, x: 640, wires: [] });
  const HARITA = COMMON + String.raw`
// Alt Kat (zhimi.vacuum.xa2): /v2/home/get_interim_file_url (pro değil), obj "<uid>/<did>/0" → gzip →
// 16 bayt başlık + width*height piksel (127 bilinmiyor, 0 duvar, 1.. oda) + sonda JSON (width, height, resolution m, x_min/y_min m, posX/posY mm, chargeHandlePos mm).
const dq = String((msg.req && (msg.req.originalUrl || msg.req.url)) || '');
const v = VACS.find((x) => x.kisa === (/[?&]d=alt/i.test(dq) ? 'alt' : 'ust'));
const k = flow.get('vac') || {};
const calis = k[v.kisa] && (k[v.kisa].calisiyor || k[v.kisa].duraklatildi || k[v.kisa].donuyor);
const onb = (flow.get('harita11') || {})[v.kisa];
const yas = onb ? Date.now() - onb.zaman : Infinity;
// Gittiği yol yalnız süpürge çalışırken/duraklatılmışken/dönerken gösterilir (2026-11-28: bitince harita temiz kalsın)
// Şarjdayken süpürge noktası tam istasyonun üstüne çizilir
const sarjda = !!(k[v.kisa] && k[v.kisa].sarjda);
// 2026-12-01: temizlenen yerler temizlik bitince de 3 saat gösterilir, sonra harita temizlenir.
// Üst Kat yolu harita dosyasından; Alt Kat'ta yol dosyası yok → harita her yenilendiğinde süpürgenin konumu eklenir.
const UC_SAAT = 3 * 3600000;
const tm = Object.assign({}, ((flow.get('temiz') || {})[v.kisa]) || {});
const tyol = () => ((flow.get('temizYol') || {})[v.kisa]) || [];
const yolEkle = (p) => {
  if (!calis || !p || !p.ok) return;
  const ty = flow.get('temizYol') || {};
  if (v.kisa === 'ust') { if (p.yol && p.yol.length) ty.ust = p.yol; }
  else if (p.robot) { const a = ty.alt || (ty.alt = []), s = a[a.length - 1]; if (!s || s[0] !== p.robot[0] || s[1] !== p.robot[1]) a.push(p.robot); if (a.length > 2000) a.splice(0, a.length - 2000); }
  flow.set('temizYol', ty);
};
const goster = (p) => {
  if (!p || !p.ok) return p;
  const taze = !calis && tm.bitis && Date.now() - tm.bitis < UC_SAAT;
  let yol = [];
  if (calis || taze) { yol = tyol(); if (!yol.length && v.kisa === 'ust') yol = p.yol || []; }
  return Object.assign({}, p, { yol, temiz: { aktif: !!calis, bas: tm.bas || null, bitis: tm.bitis || null, sureDk: tm.sureDk != null ? tm.sureDk : (k[v.kisa] && k[v.kisa].sureDk), sil: tm.bitis ? tm.bitis + UC_SAAT : null } },
    sarjda && p.sarj ? { robot: p.sarj } : {});
};
if (onb && yas < (calis ? 4000 : 300000)) { msg.payload = goster(onb); return msg; }
if (context.get('busy' + v.kisa)) { msg.payload = goster(onb) || { ok: false, hata: 'hazırlanıyor' }; return msg; }
context.set('busy' + v.kisa, true);
const indir = (url) => {
  const um = /^https:\/\/([^/]+)(\/.*)$/.exec(url);
  if (!um) throw new Error('harita adresi geçersiz');
  return new Promise((ok, no) => {
    const r = https.get({ hostname: um[1], path: um[2], timeout: 15000 }, (resp) => { const ch = []; resp.on('data', (c) => ch.push(c)); resp.on('end', () => ok(Buffer.concat(ch))); });
    r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); r.on('error', no);
  });
};
const kaydet = (p) => { const h = flow.get('harita11') || {}; h[v.kisa] = p; flow.set('harita11', h); };
// Kullanıcının haritadan çıkardığı alanlar (2026-11-25, işaretli resimden). oda = tümüyle gizle;
// nokta = o oda değerinin bu noktayı içeren parçasını gizle (harita piksel koordinatı).
const GIZLE = {
  ust: { oda: [7, 8, 9, 10, 12], nokta: [{ v: 4, x: 166, y: 177 }, { v: 5, x: 191, y: 50 }, { v: 3, x: 110, y: 160 }], kenar: [1, 255] },
  alt: { oda: [], nokta: [{ v: 3, x: 151, y: 104 }], kenar: [255, 20] },
};
function gizle(px, W, H, kural) {
  if (!kural) return px;
  const n = W * H, sil = new Uint8Array(n), seen = new Uint8Array(n), parcalar = [], enBuyuk = {};
  for (let i = 0; i < n; i++) {
    const v = px[i];
    if (!v || seen[i] || kural.kenar.includes(v)) continue;
    const parca = [i]; seen[i] = 1; let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (let k = 0; k < parca.length; k++) {
      const p = parca[k], x = p % W, y = (p / W) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < n && !seen[q] && px[q] === v) { seen[q] = 1; parca.push(q); }
    }
    parcalar.push({ v, parca, x0, x1, y0, y1 });
    if (!enBuyuk[v] || enBuyuk[v].parca.length < parca.length) enBuyuk[v] = parcalar[parcalar.length - 1];
  }
  // nokta: aynı oda değerinin, noktayı kutusunda barındıran ve odanın en büyük parçası OLMAYAN parçası gizlenir
  for (const c of parcalar) {
    const gizli = kural.oda.includes(c.v) || (c !== enBuyuk[c.v] && kural.nokta.some((q) => q.v === c.v && q.x >= c.x0 && q.x <= c.x1 && q.y >= c.y0 && q.y <= c.y1));
    if (gizli) for (const p of c.parca) sil[p] = 1;
  }
  const out = Buffer.from(px);
  for (let i = 0; i < n; i++) if (sil[i]) out[i] = 0;
  // Gizlenen odaların çevresinde kalan duvar/kenar çizgilerini de temizle (3 piksel içinde oda yoksa)
  const son = Buffer.from(out);
  for (let i = 0; i < n; i++) {
    if (!kural.kenar.includes(out[i])) continue;
    const x = i % W, y = (i / W) | 0; let yakin = false;
    for (let dy = -3; dy <= 3 && !yakin; dy++) for (let dx = -3; dx <= 3; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const w = out[yy * W + xx]; if (w && !kural.kenar.includes(w)) { yakin = true; break; }
    }
    if (!yakin) son[i] = 0;
  }
  return son;
}
// Kullanıcının mavi çizgiyle işaretlediği boşluklar (2026-11-28): kutu = [x0, y0, x1, y1] harita pikseli.
// Sonra harita düzlenir: iç delikler/beyazlar kalkar, ~85 cm'den dar girinti-çıkıntılar silinir, 20 cm'lik bloklara
// oturtulur, 1 blokluk basamaklar hizalanır, oda sınırları düz çizgi olur; yalnız dış kenara çizgi çekilir.
const DOLDUR = {
  // 2026-11-28 (2): sarı odanın solu yeşille aynı hizaya [76,72,86,158], kırmızının sağındaki girinti [168,34,205,72]
  ust: { kenar: [1, 255], odalar: [3, 4, 5, 6], kutu: [[76, 72, 86, 160], [76, 150, 150, 160], [168, 34, 205, 72], [144, 146, 157, 161], [146, 90, 152, 147], [140, 74, 152, 96], [196, 85, 206, 100], [176, 70, 206, 75], [168, 88, 197, 92], [169, 68, 176, 90], [77, 55, 93, 77], [116, 68, 126, 77], [118, 8, 125, 57], [105, 64, 114, 70], [77, 9, 122, 25], [146, 1, 168, 12], [160, 148, 203, 160]] },
  alt: { kenar: [255, 20], odalar: [1, 2, 3], kutu: [[8, 125, 16, 138], [69, 101, 89, 116], [84, 81, 90, 91], [67, 75, 88, 83], [52, 80, 56, 84], [150, 82, 170, 90], [74, 38, 88, 57], [74, 12, 88, 23], [8, 76, 58, 95], [69, 96, 92, 135]] },
};
function doldur(px, W, H, kural) {
  if (!kural) return px;
  const n = W * H, oda = (v) => kural.odalar.includes(v);
  // 1) Maske: haritada bir şey olan her yer + işaretli kutular
  let M = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (px[i]) M[i] = 1;
  for (const [a, b, c, e] of kural.kutu) for (let y = Math.max(0, b); y <= Math.min(H - 1, e); y++) for (let x = Math.max(0, a); x <= Math.min(W - 1, c); x++) M[y * W + x] = 1;
  const delikDoldur = (m) => {
    const dis = new Uint8Array(n), k = [];
    for (let i = 0; i < n; i++) { const x = i % W, y = (i / W) | 0; if ((x === 0 || y === 0 || x === W - 1 || y === H - 1) && !m[i]) { dis[i] = 1; k.push(i); } }
    for (let t = 0; t < k.length; t++) { const p = k[t], x = p % W; for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < n && !dis[q] && !m[q]) { dis[q] = 1; k.push(q); } }
    for (let i = 0; i < n; i++) if (!dis[i]) m[i] = 1;
    return m;
  };
  // Kare çekirdekli genişlet/daralt (satır sonra sütun)
  const morf = (m, r, genis) => {
    const a = new Uint8Array(n), b = new Uint8Array(n);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = genis ? 0 : 1; for (let dx = -r; dx <= r; dx++) { const xx = x + dx; const w = xx < 0 || xx >= W ? 0 : m[y * W + xx]; if (genis ? w : !w) { v = genis ? 1 : 0; break; } } a[y * W + x] = v; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = genis ? 0 : 1; for (let dy = -r; dy <= r; dy++) { const yy = y + dy; const w = yy < 0 || yy >= H ? 0 : a[yy * W + x]; if (genis ? w : !w) { v = genis ? 1 : 0; break; } } b[y * W + x] = v; }
    return b;
  };
  M = delikDoldur(M);
  const R = kural.r || 8;
  M = delikDoldur(morf(morf(M, R, true), R, false)); // ~85 cm'den dar girintileri kapat
  M = morf(morf(M, R, false), R, true);              // ~85 cm'den dar çıkıntıları ve ince çizgileri at
  // 2) Etiket: maskedeki her piksel en yakın ana odanın rengini alır
  const L = new Uint8Array(n), k = [];
  for (let i = 0; i < n; i++) if (M[i] && oda(px[i])) { L[i] = px[i]; k.push(i); }
  for (let t = 0; t < k.length; t++) { const p = k[t], x = p % W; for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < n && M[q] && !L[q]) { L[q] = L[p]; k.push(q); } }
  // 3) Oda sınırlarını yumuşat: 7×7 çoğunluk süzgeci, 3 tur
  let A = L;
  for (let tur = 0; tur < 3; tur++) {
    const B = new Uint8Array(A);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (!A[i]) continue;
      const say = {}; let en = A[i], enS = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue; const v = A[yy * W + xx]; if (!v) continue; say[v] = (say[v] || 0) + 1; if (say[v] > enS) { enS = say[v]; en = v; } }
      B[i] = en;
    }
    A = B;
  }
  // 3b) Blok ızgara: her BxB blok çoğunluk değerini alır (boş dahil) → düz, eksene paralel kenarlar
  const BL = kural.blok || 4;
  { const GW = Math.ceil(W / BL), GH = Math.ceil(H / BL), gn = GW * GH;
    let G = new Uint8Array(gn);
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
      const say = {}; let en = 0, enS = -1;
      for (let y = gy * BL; y < Math.min(H, gy * BL + BL); y++) for (let x = gx * BL; x < Math.min(W, gx * BL + BL); x++) { const v = A[y * W + x]; say[v] = (say[v] || 0) + 1; }
      for (const v in say) if (say[v] > enS) { enS = say[v]; en = +v; }
      G[gy * GW + gx] = en;
    }
    // Komşu blok etiketlerinin çoğunluğu (3×3, boşlar hariç)
    const cogun = (S, gx, gy) => { const say = {}; let en = 0, enS = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = gx + dx, y = gy + dy; if (x < 0 || y < 0 || x >= GW || y >= GH) continue; const v = S[y * GW + x]; if (!v) continue; say[v] = (say[v] || 0) + 1; if (say[v] > enS) { enS = say[v]; en = v; } } return en; };
    const gmorf = (m, genis) => { const o = new Uint8Array(gn); for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) { let v = genis ? 0 : 1; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = gx + dx, y = gy + dy; const w = x < 0 || y < 0 || x >= GW || y >= GH ? 0 : m[y * GW + x]; if (genis ? w : !w) v = genis ? 1 : 0; } o[gy * GW + gx] = v; } return o; };
    let m = G.map((v) => (v ? 1 : 0));
    m = gmorf(gmorf(m, true), false);  // tek blokluk girintiler
    m = gmorf(gmorf(m, false), true);  // tek blokluk çıkıntılar
    const G2 = new Uint8Array(gn);
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) { const i = gy * GW + gx; if (m[i]) G2[i] = cogun(G, gx, gy) || G[i]; }
    G = G2;
    // Dış kenardaki 1 blokluk basamakları çevredeki (±8 satır/sütun) en sık kenar hizasına çek
    for (const [yatayEksen, bas] of [[true, true], [true, false], [false, true], [false, false], [true, true], [true, false], [false, true], [false, false]]) {
      const N1 = yatayEksen ? GH : GW, N2 = yatayEksen ? GW : GH, at = (u, w) => (yatayEksen ? u * GW + w : w * GW + u);
      const e = new Int32Array(N1).fill(-1);
      for (let u = 0; u < N1; u++) for (let t = 0; t < N2; t++) { const w = bas ? t : N2 - 1 - t; if (G[at(u, w)]) { e[u] = w; break; } }
      const yeni = Int32Array.from(e);
      for (let u = 0; u < N1; u++) {
        if (e[u] < 0) continue;
        const say = {}; let mod = e[u], ms = 0;
        for (let k = Math.max(0, u - 8); k <= Math.min(N1 - 1, u + 8); k++) if (e[k] >= 0) { say[e[k]] = (say[e[k]] || 0) + 1; if (say[e[k]] > ms) { ms = say[e[k]]; mod = e[k]; } }
        if (Math.abs(mod - e[u]) === 1) yeni[u] = mod;
      }
      for (let u = 0; u < N1; u++) {
        if (yeni[u] === e[u]) continue;
        const ic = bas ? 1 : -1; // içe doğru adım
        if ((yeni[u] - e[u]) * ic > 0) G[at(u, e[u])] = 0;                 // çıkıntı: kenar bloğunu sil
        else G[at(u, yeni[u])] = G[at(u, e[u])];                            // girinti: dışa bir blok ekle
      }
    }
    // Oda sınırlarını düz çizgi yap: her oda çifti için sınır çoğunlukla yataysa ortanca satıra, dikeyse ortanca sütuna çekilir
    const ciftler = {};
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
      const a = G[gy * GW + gx]; if (!a) continue;
      if (gx + 1 < GW) { const b = G[gy * GW + gx + 1]; if (b && b !== a) { const k = Math.min(a, b) + '-' + Math.max(a, b); (ciftler[k] = ciftler[k] || { d: [], y: [] }).d.push(gx + 1); } }
      if (gy + 1 < GH) { const b = G[(gy + 1) * GW + gx]; if (b && b !== a) { const k = Math.min(a, b) + '-' + Math.max(a, b); (ciftler[k] = ciftler[k] || { d: [], y: [] }).y.push(gy + 1); } }
    }
    const ort = (s) => { const t = s.slice().sort((p, q) => p - q); return t[t.length >> 1]; };
    for (const k in ciftler) {
      const [a, b] = k.split('-').map(Number), c = ciftler[k], yatay = c.y.length >= c.d.length, s = ort(yatay ? c.y : c.d);
      const N1 = yatay ? GW : GH, N2 = yatay ? GH : GW, at = (u, w) => (yatay ? w * GW + u : u * GW + w);
      // hangi oda düşük tarafta: ortalama konum
      let sa = 0, na = 0, sb = 0, nb = 0;
      for (let u = 0; u < N1; u++) for (let w = 0; w < N2; w++) { const v = G[at(u, w)]; if (v === a) { sa += w; na++; } else if (v === b) { sb += w; nb++; } }
      const [dus, yuk] = sa / na < sb / nb ? [a, b] : [b, a];
      for (let u = 0; u < N1; u++) {
        let varA = false, varB = false; for (let w = 0; w < N2; w++) { const v = G[at(u, w)]; if (v === a) varA = true; if (v === b) varB = true; }
        if (!varA || !varB) continue;
        for (let w = 0; w < N2; w++) { const i = at(u, w); if (G[i] === a || G[i] === b) G[i] = w < s ? dus : yuk; }
      }
    }
    const C = new Uint8Array(n);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) C[y * W + x] = G[((y / BL) | 0) * GW + ((x / BL) | 0)];
    A = C; }
  // 4) Dış kenara tek piksel çizgi
  const out = Buffer.from(A);
  for (let i = 0; i < n; i++) { if (!A[i]) continue; const x = i % W; for (const q of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (q < 0 || q >= n || !A[q]) { out[i] = kural.kenar[0]; break; } }
  return out;
}
try {
  const S = readJson(SESSION_FILE, null);
  if (!S) throw new Error('oturum yok');
  if (v.kisa === 'alt') {
    const u = await xiaomi(S, '/v2/home/get_interim_file_url', { obj_name: S.userId + '/' + v.did + '/0' });
    if (!u || !u.url) throw new Error('harita adresi yok');
    const b = zlib.gunzipSync(await indir(u.url));
    let j = null, js = -1;
    for (let i = b.indexOf(123, 16); i >= 0 && i < b.length; i = b.indexOf(123, i + 1)) {
      try { const t = b.slice(i).toString('utf8').replace(/\0+$/, ''); const o = JSON.parse(t); if (o && o.width && o.height) { j = o; js = i; break; } } catch (e) {}
    }
    if (!j) throw new Error('harita bilgisi okunamadı');
    const n = j.width * j.height, bas = js - n;
    if (bas < 0) throw new Error('harita boyutu tutmuyor');
    const out = Buffer.alloc(n);
    for (let i = 0; i < n; i++) { const x = b[bas + i]; out[i] = x === 127 ? 0 : x === 0 ? 255 : x === 255 ? 20 : x; }
    const res = j.resolution || 0.05;
    const px = (xmm, ymm) => [Math.round((xmm / 1000 - j.x_min) / res), Math.round((ymm / 1000 - j.y_min) / res)];
    msg.payload = { ok: true, zaman: Date.now(), w: j.width, h: j.height, px: doldur(gizle(out, j.width, j.height, GIZLE.alt), j.width, j.height, DOLDUR.alt).toString('base64'), yol: [],
      robot: j.posX != null ? px(j.posX, j.posY) : null, sarj: Array.isArray(j.chargeHandlePos) ? px(j.chargeHandlePos[0], j.chargeHandlePos[1]) : null };
    kaydet(msg.payload); yolEkle(msg.payload); msg.payload = goster(msg.payload);
    return msg;
  }
  const pr = await xiaomi(S, '/miotspec/prop/get', { params: [{ did: v.did, siid: 10, piid: 1 }] });
  const p0 = Array.isArray(pr) && pr.find((x) => x.code === 0);
  if (!p0) throw new Error('harita adı yok');
  const obj = JSON.parse(p0.value).obj_name;
  const u = await xiaomi(S, '/v2/home/get_interim_file_url_pro', { obj_name: obj });
  if (!u || !u.url) throw new Error('harita adresi yok');
  const raw = await indir(u.url);
  const pk = JSON.parse(raw.toString('utf8'));
  if (pk.version !== 2) throw new Error('bilinmeyen harita sürümü');
  const IV = Buffer.from('ABCDEF1234123412');
  const m16 = Buffer.from(v.model.slice(-16));
  const c1 = crypto.createCipheriv('aes-128-cbc', m16, IV);
  const key = crypto.createHash('md5').update(Buffer.concat([c1.update(Buffer.concat([m16, Buffer.from(v.did)])), c1.final()])).digest();
  let b = pk.data.replace(/_/g, '/').replace(/-/g, '+'); b += '='.repeat((4 - b.length % 4) % 4);
  const d = crypto.createDecipheriv('aes-128-cbc', key, IV);
  const j = JSON.parse(zlib.inflateSync(Buffer.concat([d.update(Buffer.from(b, 'base64')), d.final()])).toString('utf8'));
  const px = (x, y) => [Math.round((x - j.origin_x) / j.resolution), Math.round((y - j.origin_y) / j.resolution)];
  const yol = ((j.paths && j.paths.points) || []).map((q) => px(q.x, q.y));
  msg.payload = { ok: true, zaman: Date.now(), w: j.width, h: j.height, px: doldur(gizle(zlib.inflateSync(Buffer.from(j.map_data, 'base64')), j.width, j.height, GIZLE.ust), j.width, j.height, DOLDUR.ust).toString('base64'),
    yol, robot: j.position ? px(j.position.x, j.position.y) : null, sarj: j.have_pile ? px(j.pile_x, j.pile_y) : null };
  kaydet(msg.payload); yolEkle(msg.payload); msg.payload = goster(msg.payload);
} catch (e) {
  msg.payload = onb ? Object.assign({}, goster(onb), { uyari: String(e.message || e).slice(0, 80) }) : { ok: false, hata: String(e.message || e).slice(0, 100) };
} finally { context.set('busy' + v.kisa, false); }
return msg;
`;
  const fn = add({ type: 'function', name: 'süpürge haritası', outputs: 1, libs: [...LIBS, { var: 'zlib', module: 'zlib' }], x: 420, wires: [[res]], func: HARITA });
  add({ type: 'http in', name: 'GET /xiaomi/api/supurge/harita', url: '/xiaomi/api/supurge/harita', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[fn]] });
  row();
}
// ---------------- 8) iHost UI kartlarını bir kez oluştur (varsa dokunmaz) ----------------
{
  const KART = COMMON + String.raw`
const tok = fs.readFileSync(IHOST_TOKEN_FILE, 'utf8').trim();
const call = async (method, body) => {
  const s = body ? JSON.stringify(body) : null;
  const r = await req({ protocol: 'http:', hostname: '192.168.1.112', port: 80, path: '/open-api/v1/rest/ui/cards', method,
    headers: Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, s ? { 'Content-Length': Buffer.byteLength(s) } : {}) }, s);
  let j; try { j = JSON.parse(r.body); } catch (e) { j = { raw: String(r.body).slice(0, 200) }; }
  return { status: r.status, json: j };
};
const st = readJson(STATE_FILE, { reg: {}, last: {}, val: {} });
st.kart = st.kart || {};
let mevcut = '';
try { const liste = await call('GET'); mevcut = JSON.stringify(liste.json); } catch (e) { node.warn('kart listesi okunamadı: ' + (e.message || e)); return null; }
const info = flow.get('info') || {}; info.kart = {};
const KARTLAR = [];
for (const v of VACS) {
  KARTLAR.push({ key: v.key, ad: v.kisa, label: v.baslik, yol: '/xiaomi/supurge?d=' + v.kisa });
  KARTLAR.push({ key: v.key + ':harita', ad: v.kisa + '-harita', label: v.baslik.replace('SÜPÜRGE', 'HARİTA'), yol: '/xiaomi/supurge?harita=1&d=' + v.kisa });
}
for (const c of KARTLAR) {
  const src = 'http://192.168.1.112:1880' + c.yol;
  if (st.kart[c.key] || mevcut.includes(c.yol)) { info.kart[c.ad] = 'zaten var'; continue; }
  let r;
  try { r = await call('POST', { label: c.label, web_settings: { default: '2×1', dimensions: [{ size: '2×1', src }, { size: '1×1', src }], drawer_component: { src } },
    cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src }] } }); } catch (e) { info.kart[c.ad] = 'hata ' + String(e.message || e).slice(0, 100); continue; }
  info.kart[c.ad] = r.status + ' ' + JSON.stringify(r.json).slice(0, 200);
  const id = r.json && r.json.data && (r.json.data.id || r.json.data.card_id);
  if (r.status === 200 && r.json && r.json.error === 0) { st.kart[c.key] = id || true; writeJson(STATE_FILE, st); }
}
flow.set('info', info);
return null;
`;
  const fn = add({ type: 'function', name: 'süpürge kartları', func: KART, outputs: 0, libs: LIBS, x: 420, wires: [] });
  add({ type: 'inject', name: 'bir kez', props: [], repeat: '', crontab: '', once: true, onceDelay: '15', topic: '', x: 150, wires: [[fn]] });
  row();
}
// ---------------- 9) Sensör pilleri (2026-12-03): 30 dk'da bir hub'dan (bulut RPC, salt okunur get_device_prop_exp) voltaj ----------------
// Yüzde: zigbee2mqtt'nin Xiaomi aralığı 2850 mV = %0 … 3000 mV = %100 (CR2032/CR2450). GET /xiaomi/api/pil → { ok, pil: { <iHost seri>: { yuzde, mv, ad } } }
// Kimlikler sabit (xmkpil…): diğer düğümlerin sıralı kimlikleri kaymasın.
{
  const PIL = COMMON + String.raw`
const st = readJson(STATE_FILE, { reg: {} });
const S = readJson(SESSION_FILE, null);
if (!S || !S.ssecurity) return null;
const liste = SENSORS.filter((s) => st.reg[s.did]);
try {
  const r = await xiaomi(S, '/home/rpc/' + HUB.did, { method: 'get_device_prop_exp', params: liste.map((s) => [s.did, 'voltage']) });
  const pil = {};
  liste.forEach((s, i) => { const mv = Number(Array.isArray(r) && Array.isArray(r[i]) ? r[i][0] : NaN);
    if (mv > 1000 && mv < 4000) pil[st.reg[s.did].serial_number] = { yuzde: Math.max(0, Math.min(100, Math.round((mv - 2850) / 1.5))), mv, ad: s.name }; });
  flow.set('pil', { zaman: Date.now(), pil });
  node.status({ fill: 'green', shape: 'dot', text: Object.values(pil).map((p) => p.mv).join(' / ') + ' mV' });
} catch (e) { node.status({ fill: 'red', shape: 'ring', text: String(e.message).slice(0, 40) }); }
return null;
`;
  const fn = add({ id: 'xmkpil0000000001', type: 'function', name: 'sensör pilleri', func: PIL, outputs: 0, libs: LIBS, x: 420, wires: [] });
  add({ id: 'xmkpil0000000002', type: 'inject', name: '30 dk', props: [], repeat: '1800', crontab: '', once: true, onceDelay: '20', topic: '', x: 150, wires: [[fn]] });
  row();
  const res = add({ id: 'xmkpil0000000003', type: 'http response', name: 'json', statusCode: '200', headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' }, x: 640, wires: [] });
  const fn2 = add({ id: 'xmkpil0000000004', type: 'function', name: 'pil durumu', outputs: 1, x: 420, wires: [[res]], func: "const p = flow.get('pil') || {};\nmsg.payload = { ok: !!p.zaman, zaman: p.zaman || null, pil: p.pil || {} };\nreturn msg;" });
  add({ id: 'xmkpil0000000005', type: 'http in', name: 'GET /xiaomi/api/pil', url: '/xiaomi/api/pil', method: 'get', upload: false, swaggerDoc: '', x: 170, wires: [[fn2]] });
  row();
}

const flowObj = { id: TAB, label: 'Xiaomi Köprüsü', disabled: false, info: 'Xiaomi bulutu → iHost sanal sensörler. Salt okur (Xiaomi). Geri almak: bu sekmeyi sil + iHost\'tan sanal cihazı sil.', nodes, configs: [] };
writeFileSync(join(here, 'kopru-flow.json'), JSON.stringify(flowObj, null, 1));
console.log(`kopru-flow.json yazıldı: ${nodes.length} düğüm`);


