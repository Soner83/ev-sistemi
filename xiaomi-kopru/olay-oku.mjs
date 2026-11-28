// Son 1 saatte hub ve sensörlerin bulut olay kayıtlarını SALT OKUNUR listeler.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url));
const S = JSON.parse(fs.readFileSync(path.join(DIR, 'gizli', 'oturum.json'), 'utf8'));
const ALL = JSON.parse(fs.readFileSync(path.join(DIR, 'gizli', 'cihazlar.json'), 'utf8'));
const b64 = (b) => Buffer.from(b).toString('base64'); const unb64 = (s) => Buffer.from(s, 'base64');
function rc4(k, data) { const key = unb64(k); const T = [...Array(256).keys()]; let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + T[i] + key[i % key.length]) & 255; [T[i], T[j]] = [T[j], T[i]]; }
  let i = 0; j = 0; const st = () => { i = (i + 1) & 255; j = (j + T[i]) & 255; [T[i], T[j]] = [T[j], T[i]]; return T[(T[i] + T[j]) & 255]; };
  for (let q = 0; q < 1024; q++) st(); const o = Buffer.alloc(data.length); for (let q = 0; q < data.length; q++) o[q] = data[q] ^ st(); return o; }
async function api(p, data) {
  const url = `https://sg.api.io.mi.com/app${p}`;
  const nb = Buffer.alloc(12); crypto.randomBytes(8).copy(nb); nb.writeUInt32BE(Math.floor(Date.now() / 60000), 8); const nonce = b64(nb);
  const sn = b64(crypto.createHash('sha256').update(Buffer.concat([unb64(S.ssecurity), unb64(nonce)])).digest());
  const sig = (pp) => b64(crypto.createHash('sha1').update(['POST', p, ...Object.entries(pp).map(([k, v]) => `${k}=${v}`), sn].join('&')).digest());
  const pr = { data: JSON.stringify(data) }; pr.rc4_hash__ = sig(pr);
  for (const k of Object.keys(pr)) pr[k] = b64(rc4(sn, Buffer.from(pr[k])));
  pr.signature = sig(pr); pr.ssecurity = S.ssecurity; pr._nonce = nonce;
  const r = await fetch(url, { method: 'POST', body: new URLSearchParams(pr), headers: { 'Accept-Encoding': 'identity', 'User-Agent': 'Android-7.1.1-1.0.0-ONEPLUS A3010-136-KQWERTYUIOPAS APP/xiaomi.smarthome APPV/62830', 'Content-Type': 'application/x-www-form-urlencoded', 'x-xiaomi-protocal-flag-cli': 'PROTOCAL-HTTP2', 'MIOT-ENCRYPT-ALGORITHM': 'ENCRYPT-RC4',
    Cookie: `userId=${S.userId}; yetAnotherServiceToken=${S.serviceToken}; serviceToken=${S.serviceToken}; locale=en_GB; timezone=GMT+03:00; is_daylight=0; dst_offset=0; channel=MI_APP_STORE` } });
  return JSON.parse(rc4(sn, unb64(await r.text())).toString('utf8'));
}
const now = Math.floor(Date.now() / 1000); const from = now - 3600;
const rows = [];
for (const d of ALL.sg.filter((x) => /^lumi\./.test(x.model))) {
  for (const [type, key] of [['prop', 'device_log'], ['event', 'arming'], ['prop', 'arming'], ['event', 'alarm'], ['prop', 'alarm'], ['event', 'alarm_triggering']]) {
    if (d.model !== 'lumi.gateway.mieu01' && key !== 'device_log') continue;
    const r = await api('/user/get_user_device_data', { did: d.did, key, type, time_start: from, time_end: now + 60, limit: 50 });
    for (const e of r.result || []) rows.push([e.time, `${d.name} [${type}/${key}] ${String(e.value).slice(0, 120)}`]);
  }
}
rows.sort((a, b) => a[0] - b[0]);
for (const [t, s] of rows) console.log(new Date(t * 1000).toLocaleTimeString('tr-TR'), s);
console.log(`(${rows.length} kayıt, son 1 saat)`);
