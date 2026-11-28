// Canlı gecikme testi (SALT OKUNUR). Kayıtlı oturumla Xiaomi bulutundan
// pencere/hareket sensörlerinin son olayını 3 sn'de bir okur, yeni olay görünce
// olay saati ile görülme saati arasındaki gecikmeyi yazar. Süre: SURE sn (varsayılan 150).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const S = JSON.parse(fs.readFileSync(path.join(DIR, 'gizli', 'oturum.json'), 'utf8'));
const ALL = JSON.parse(fs.readFileSync(path.join(DIR, 'gizli', 'cihazlar.json'), 'utf8'));
const COUNTRY = 'sg';
const SURE = Number(process.env.SURE || 150);
const OUT = path.join(DIR, 'canli-sonuc.txt');
const log = (s) => { console.log(s); fs.appendFileSync(OUT, s + '\n'); };
fs.writeFileSync(OUT, `Canlı test ${new Date().toLocaleString('tr-TR')}\n`);

const b64 = (b) => Buffer.from(b).toString('base64');
const unb64 = (s) => Buffer.from(s, 'base64');
function rc4(keyB64, data) {
  const key = unb64(keyB64); const T = [...Array(256).keys()]; let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + T[i] + key[i % key.length]) & 255; [T[i], T[j]] = [T[j], T[i]]; }
  let i = 0; j = 0;
  const step = () => { i = (i + 1) & 255; j = (j + T[i]) & 255; [T[i], T[j]] = [T[j], T[i]]; return T[(T[i] + T[j]) & 255]; };
  for (let k = 0; k < 1024; k++) step();
  const out = Buffer.alloc(data.length); for (let k = 0; k < data.length; k++) out[k] = data[k] ^ step();
  return out;
}
const UA = 'Android-7.1.1-1.0.0-ONEPLUS A3010-136-KQWERTYUIOPAS APP/xiaomi.smarthome APPV/62830';
function genNonce() { const b = Buffer.alloc(12); crypto.randomBytes(8).copy(b); b.writeUInt32BE(Math.floor(Date.now() / 60000), 8); return b64(b); }
const signedNonce = (n) => b64(crypto.createHash('sha256').update(Buffer.concat([unb64(S.ssecurity), unb64(n)])).digest());
const encSig = (url, sn, p) => b64(crypto.createHash('sha1').update(['POST', url.split('com')[1].replace('/app/', '/'), ...Object.entries(p).map(([k, v]) => `${k}=${v}`), sn].join('&')).digest());
async function api(p, data) {
  const url = `https://${COUNTRY}.api.io.mi.com/app${p}`;
  const nonce = genNonce(); const sn = signedNonce(nonce);
  const params = { data: JSON.stringify(data) };
  params.rc4_hash__ = encSig(url, sn, params);
  for (const k of Object.keys(params)) params[k] = b64(rc4(sn, Buffer.from(params[k])));
  params.signature = encSig(url, sn, params); params.ssecurity = S.ssecurity; params._nonce = nonce;
  const res = await fetch(url, { method: 'POST', body: new URLSearchParams(params), headers: {
    'Accept-Encoding': 'identity', 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded',
    'x-xiaomi-protocal-flag-cli': 'PROTOCAL-HTTP2', 'MIOT-ENCRYPT-ALGORITHM': 'ENCRYPT-RC4',
    Cookie: `userId=${S.userId}; yetAnotherServiceToken=${S.serviceToken}; serviceToken=${S.serviceToken}; locale=en_GB; timezone=GMT+03:00; is_daylight=0; dst_offset=0; channel=MI_APP_STORE` } });
  if (res.status !== 200) throw new Error('HTTP ' + res.status);
  return JSON.parse(rc4(sn, unb64(await res.text())).toString('utf8'));
}

const sensors = ALL[COUNTRY].filter((d) => /^lumi\.sensor_(motion|magnet)/.test(d.model));
const last = {};
const now0 = () => Math.floor(Date.now() / 1000);
// başlangıç: son kayıtlar
for (const s of sensors) {
  const r = await api('/user/get_user_device_data', { did: s.did, key: 'device_log', type: 'prop', time_start: now0() - 30 * 86400, time_end: now0(), limit: 3 });
  const a = r?.result || [];
  last[s.did] = a[0]?.time || 0;
  log(`${s.name}: son kayıt ${a[0] ? new Date(a[0].time * 1000).toLocaleString('tr-TR') + ' ' + a[0].value : 'yok (30 gün)'}`);
}
log(`\n>>> ŞİMDİ pencereyi aç-kapat / sensörün önünden geç. ${SURE} sn dinleniyor...\n`);
const end = Date.now() + SURE * 1000;
while (Date.now() < end) {
  for (const s of sensors) {
    try {
      const r = await api('/user/get_user_device_data', { did: s.did, key: 'device_log', type: 'prop', time_start: now0() - 600, time_end: now0() + 60, limit: 5 });
      for (const e of (r?.result || []).filter((x) => x.time > last[s.did]).sort((a, b) => a.time - b.time)) {
        log(`${new Date().toLocaleTimeString('tr-TR')}  ${s.name}: ${e.value}  (olay ${new Date(e.time * 1000).toLocaleTimeString('tr-TR')}, gecikme ~${now0() - e.time} sn)`);
        last[s.did] = e.time;
      }
    } catch (e) { log(`hata ${s.name}: ${e.message}`); }
  }
  await new Promise((r) => setTimeout(r, 3000));
}
log('\nTest bitti.');
