// Salt okunur yoklama: hub, kumanda ve derece cihazından hangi veriler okunabiliyor?
// Kayıtlı oturumu kullanır. Gizli bilgi basmaz. Hiçbir ayar değiştirmez (yalnızca get_* / okuma).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dgram from 'node:dgram';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const S = JSON.parse(fs.readFileSync(path.join(DIR, 'gizli', 'oturum.json'), 'utf8'));
const ALL = JSON.parse(fs.readFileSync(path.join(DIR, 'gizli', 'cihazlar.json'), 'utf8'));
const b64 = (b) => Buffer.from(b).toString('base64'); const unb64 = (s) => Buffer.from(s, 'base64');
const md5 = (s) => crypto.createHash('md5').update(s).digest();
function rc4(k, data) { const key = unb64(k); const T = [...Array(256).keys()]; let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + T[i] + key[i % key.length]) & 255; [T[i], T[j]] = [T[j], T[i]]; }
  let i = 0; j = 0; const st = () => { i = (i + 1) & 255; j = (j + T[i]) & 255; [T[i], T[j]] = [T[j], T[i]]; return T[(T[i] + T[j]) & 255]; };
  for (let q = 0; q < 1024; q++) st(); const o = Buffer.alloc(data.length); for (let q = 0; q < data.length; q++) o[q] = data[q] ^ st(); return o; }
async function api(country, p, data) {
  const url = (country === 'cn' ? 'https://' : `https://${country}.`) + `api.io.mi.com/app${p}`;
  const nb = Buffer.alloc(12); crypto.randomBytes(8).copy(nb); nb.writeUInt32BE(Math.floor(Date.now() / 60000), 8); const nonce = b64(nb);
  const sn = b64(crypto.createHash('sha256').update(Buffer.concat([unb64(S.ssecurity), unb64(nonce)])).digest());
  const sig = (pp) => b64(crypto.createHash('sha1').update(['POST', p, ...Object.entries(pp).map(([k, v]) => `${k}=${v}`), sn].join('&')).digest());
  const pr = { data: JSON.stringify(data) }; pr.rc4_hash__ = sig(pr);
  for (const k of Object.keys(pr)) pr[k] = b64(rc4(sn, Buffer.from(pr[k])));
  pr.signature = sig(pr); pr.ssecurity = S.ssecurity; pr._nonce = nonce;
  const r = await fetch(url, { method: 'POST', body: new URLSearchParams(pr), headers: { 'Accept-Encoding': 'identity', 'User-Agent': 'Android-7.1.1-1.0.0-ONEPLUS A3010-136-KQWERTYUIOPAS APP/xiaomi.smarthome APPV/62830', 'Content-Type': 'application/x-www-form-urlencoded', 'x-xiaomi-protocal-flag-cli': 'PROTOCAL-HTTP2', 'MIOT-ENCRYPT-ALGORITHM': 'ENCRYPT-RC4',
    Cookie: `userId=${S.userId}; yetAnotherServiceToken=${S.serviceToken}; serviceToken=${S.serviceToken}; locale=en_GB; timezone=GMT+03:00; is_daylight=0; dst_offset=0; channel=MI_APP_STORE` } });
  if (r.status !== 200) return { http: r.status };
  try { return JSON.parse(rc4(sn, unb64(await r.text())).toString('utf8')); } catch { return { parse: 'fail' }; }
}
function miio(ip, tokenHex, method, params) {
  return new Promise((resolve) => {
    const token = Buffer.from(tokenHex, 'hex'); const key = md5(token); const iv = md5(Buffer.concat([key, token]));
    const sock = dgram.createSocket('udp4'); let stage = 0;
    const done = (v) => { try { sock.close(); } catch {} resolve(v); };
    const t = setTimeout(() => done({ error: 'zaman aşımı' }), 4000);
    sock.on('message', (m) => {
      if (stage === 0) { stage = 1; const did = m.readUInt32BE(8), stamp = m.readUInt32BE(12);
        const c = crypto.createCipheriv('aes-128-cbc', key, iv); const enc = Buffer.concat([c.update(JSON.stringify({ id: Date.now() % 100000, method, params })), c.final()]);
        const hd = Buffer.alloc(32); hd.writeUInt16BE(0x2131, 0); hd.writeUInt16BE(32 + enc.length, 2); hd.writeUInt32BE(did, 8); hd.writeUInt32BE(stamp + 1, 12); token.copy(hd, 16);
        md5(Buffer.concat([hd, enc])).copy(hd, 16); sock.send(Buffer.concat([hd, enc]), 54321, ip);
      } else { clearTimeout(t); try { const d = crypto.createDecipheriv('aes-128-cbc', key, iv); done(JSON.parse(Buffer.concat([d.update(m.subarray(32)), d.final()]).toString('utf8').replace(/\0+$/, ''))); } catch { done({ error: 'çözülemedi' }); } }
    });
    const h = Buffer.alloc(32, 0xff); h.writeUInt16BE(0x2131, 0); h.writeUInt16BE(32, 2); sock.send(h, 54321, ip);
  });
}
const short = (o) => JSON.stringify(o).slice(0, 220);
const now = Math.floor(Date.now() / 1000);
const sg = ALL.sg;
const hub = sg.find((d) => d.model === 'lumi.gateway.mieu01');
const btn = sg.find((d) => d.model === 'lumi.sensor_switch.v2');
const hts = Object.entries(ALL).flatMap(([c, l]) => l.filter((d) => /sensor_ht/.test(d.model)).map((d) => ({ c, d })));

if (0) console.log('=== KUMANDA', btn.name);
if (0) for (const [type, key] of [['prop', 'device_log'], ['event', 'click'], ['event', 'double_click'], ['event', 'long_click_press'], ['prop', 'voltage'], ['prop', 'battery']]) {
  const r = await api('sg', '/user/get_user_device_data', { did: btn.did, key, type, time_start: now - 30 * 86400, time_end: now, limit: 3 });
  console.log(` ${type}/${key}:`, short(r.result ?? r));
}

console.log('\n=== DERECE');
for (const { c, d } of hts) {
  console.log(` [${c}] ${d.name} model ${d.model} online ${d.isOnline}`);
  const r1 = await api(c, '/miotspec/prop/get', { params: [{ did: d.did, siid: 2, piid: 1 }, { did: d.did, siid: 2, piid: 2 }, { did: d.did, siid: 3, piid: 1 }] });
  console.log('  miotspec get:', short(r1.result ?? r1));
  for (const [type, key] of [['prop', 'device_log'], ['event', '4100'], ['event', '4102'], ['event', '4109'], ['prop', 'temp'], ['prop', 'humi'], ['event', 'prop.2.1'], ['prop', '2.1'], ['prop', 'prop.2.1']]) {
    const r = await api(c, '/user/get_user_device_data', { did: d.did, key, type, time_start: now - 7 * 86400, time_end: now, limit: 2 });
    const a = r.result; if (Array.isArray(a) && a.length) console.log(`  ${type}/${key}: ${a.length} kayıt, son ${new Date(a[0].time * 1000).toLocaleString('tr-TR')} ${String(a[0].value).slice(0, 80)}`);
  }
}

console.log('\n=== HUB', hub.name, hub.localip);
const rc = await api('sg', `/home/rpc/${hub.did}`, { method: 'get_prop', params: ['illumination', 'rgb', 'arming'] });
console.log(' bulut get_prop:', short(rc));
for (const [m, p] of [['get_prop', ['illumination', 'rgb']], ['get_arming', []], ['get_arming_time', []], ['get_alarming_volume', []], ['get_gateway_volume', []], ['get_doorbell_volume', []], ['get_illumination', []]]) {
  const r = await miio(hub.localip, hub.token, m, p);
  console.log(` yerel ${m}:`, short(r.error ?? r.result));
}

