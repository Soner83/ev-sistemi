// Xiaomi fizibilite testi (SALT OKUNUR). Hiçbir cihaz ayarı değiştirmez.
// 1) Xiaomi bulutuna senin girişinle bağlanır, cihaz listesini alır.
// 2) Sensörlerin olay geçmişini buluttan okumayı dener.
// 3) Hub'a yerel (miIO) okuma dener.
// Şifre sadece bu pencerede istenir, dosyaya YAZILMAZ.
// Gizli bilgiler (token, oturum) sadece gizli\ klasörüne yazılır, ekrana basılmaz.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dgram from 'node:dgram';
import { fileURLToPath } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const GIZLI = path.join(DIR, 'gizli');
fs.mkdirSync(GIZLI, { recursive: true });
const OUT = path.join(DIR, 'sonuc.txt');
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(OUT, s + '\n'); };
fs.writeFileSync(OUT, `Fizibilite ${new Date().toISOString()}\n`);

// ---------- yardımcılar ----------
const b64 = (b) => Buffer.from(b).toString('base64');
const unb64 = (s) => Buffer.from(s, 'base64');
const md5 = (s) => crypto.createHash('md5').update(s).digest();
const randLetters = (n) => Array.from({ length: n }, () => String.fromCharCode(65 + crypto.randomInt(26))).join('');

function ask(q, hidden) {
  return new Promise((res) => {
    process.stdout.write(q);
    const stdin = process.stdin;
    stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
    let s = '';
    const on = (c) => {
      for (const ch of c) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', on);
          process.stdout.write('\n'); res(s); return;
        }
        if (ch === '\u0003') process.exit(1);
        if (ch === '\b' || ch === '\x7f') { if (s) { s = s.slice(0, -1); process.stdout.write('\b \b'); } }
        else { s += ch; process.stdout.write(hidden ? '*' : ch); }
      }
    };
    stdin.on('data', on);
  });
}

// cihaz kimliği sabit kalsın (Xiaomi "yeni cihaz" uyarısını azaltır)
const devFile = path.join(GIZLI, 'deviceId.txt');
const deviceId = fs.existsSync(devFile) ? fs.readFileSync(devFile, 'utf8').trim() : randLetters(16).toLowerCase();
fs.writeFileSync(devFile, deviceId);
const UA = `Android-7.1.1-1.0.0-ONEPLUS A3010-136-${randLetters(13)} APP/xiaomi.smarthome APPV/62830`;

function parseXJson(t) { return JSON.parse(t.replace('&&&START&&&', '')); }
function cookieVal(res, name) {
  for (const c of res.headers.getSetCookie()) { const m = c.match(new RegExp(`^${name}=([^;]*)`)); if (m && m[1] && m[1] !== 'EXPIRED') return m[1]; }
  return null;
}

// ---------- RC4 imzalı bulut çağrısı ----------
function rc4(keyB64, data) {
  const key = unb64(keyB64); const S = [...Array(256).keys()]; let j = 0;
  for (let i = 0; i < 256; i++) { j = (j + S[i] + key[i % key.length]) & 255; [S[i], S[j]] = [S[j], S[i]]; }
  let i = 0; j = 0;
  const step = () => { i = (i + 1) & 255; j = (j + S[i]) & 255; [S[i], S[j]] = [S[j], S[i]]; return S[(S[i] + S[j]) & 255]; };
  for (let k = 0; k < 1024; k++) step();
  const out = Buffer.alloc(data.length); for (let k = 0; k < data.length; k++) out[k] = data[k] ^ step();
  return out;
}
const encStr = (sn, s) => b64(rc4(sn, Buffer.from(s, 'utf8')));
const decStr = (sn, s) => rc4(sn, unb64(s)).toString('utf8');
function genNonce() { const b = Buffer.alloc(12); crypto.randomBytes(8).copy(b); b.writeUInt32BE(Math.floor(Date.now() / 60000), 8); return b64(b); }
const signedNonce = (ssec, nonce) => b64(crypto.createHash('sha256').update(Buffer.concat([unb64(ssec), unb64(nonce)])).digest());
function encSig(url, method, sn, params) {
  const parts = [method, url.split('com')[1].replace('/app/', '/'), ...Object.entries(params).map(([k, v]) => `${k}=${v}`), sn];
  return b64(crypto.createHash('sha1').update(parts.join('&')).digest());
}

let S = {}; // oturum
async function api(country, p, data) {
  const url = (country === 'cn' ? 'https://' : `https://${country}.`) + 'api.io.mi.com/app' + p;
  const nonce = genNonce(); const sn = signedNonce(S.ssecurity, nonce);
  const params = { data: JSON.stringify(data) };
  params.rc4_hash__ = encSig(url, 'POST', sn, params);
  for (const k of Object.keys(params)) params[k] = encStr(sn, params[k]);
  params.signature = encSig(url, 'POST', sn, params);
  params.ssecurity = S.ssecurity; params._nonce = nonce;
  const res = await fetch(url, {
    method: 'POST', body: new URLSearchParams(params),
    headers: {
      'Accept-Encoding': 'identity', 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded',
      'x-xiaomi-protocal-flag-cli': 'PROTOCAL-HTTP2', 'MIOT-ENCRYPT-ALGORITHM': 'ENCRYPT-RC4',
      Cookie: `userId=${S.userId}; yetAnotherServiceToken=${S.serviceToken}; serviceToken=${S.serviceToken}; locale=en_GB; timezone=GMT+03:00; is_daylight=0; dst_offset=0; channel=MI_APP_STORE`,
    },
  });
  const t = await res.text();
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
  return JSON.parse(decStr(sn, t));
}

// ---------- giriş (basit çerez kavanozu ile) ----------
const JAR = new Map();
function eat(res) {
  for (const c of res.headers.getSetCookie()) {
    const m = c.match(/^([^=]+)=([^;]*)/); if (!m) continue;
    if (!m[2] || m[2] === 'EXPIRED') JAR.delete(m[1]); else JAR.set(m[1], m[2]);
  }
}
const jarStr = () => [...JAR].map(([k, v]) => `${k}=${v}`).join('; ');
const LH = () => ({ 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Cookie: jarStr() });
async function req(url, opt = {}, follow = false) {
  let r = await fetch(url, { ...opt, headers: { ...LH(), ...(opt.headers || {}) }, redirect: 'manual' }); eat(r);
  let hops = 0;
  while (follow && r.status >= 300 && r.status < 400 && r.headers.get('location') && hops++ < 10) {
    url = new URL(r.headers.get('location'), url).toString();
    r = await fetch(url, { headers: LH(), redirect: 'manual' }); eat(r);
  }
  return r;
}
const qs = (o) => new URLSearchParams(o).toString();

async function twoFa(nurl) {
  await req(nurl, {}, true);
  const context = new URL(nurl).searchParams.get('context');
  await req('https://account.xiaomi.com/identity/list?' + qs({ sid: 'xiaomiio', context, _locale: 'en_US' }), {}, true);
  const sr = await req('https://account.xiaomi.com/identity/auth/sendEmailTicket?' + qs({ _dc: String(Date.now()), sid: 'xiaomiio', context, mask: '0', _locale: 'en_US' }),
    { method: 'POST', body: qs({ retry: '0', icode: '', _json: 'true', ick: JAR.get('ick') || '' }) });
  const st = await sr.text();
  log(`\nXiaomi doğrulama kodu e-postana gönderildi (yanıt: ${st.replace('&&&START&&&', '').slice(0, 80)})`);
  const code = (await ask('E-postadaki doğrulama kodu: ', false)).trim();
  const vr = await req('https://account.xiaomi.com/identity/auth/verifyEmail?' + qs({ _flag: '8', _json: 'true', sid: 'xiaomiio', context, mask: '0', _locale: 'en_US' }),
    { method: 'POST', body: qs({ _flag: '8', ticket: code, trust: 'false', _json: 'true', ick: JAR.get('ick') || '' }) });
  const vt = await vr.text();
  let finish = null;
  try { finish = parseXJson(vt).location; } catch { finish = vr.headers.get('location') || (vt.match(/https:\/\/account\.xiaomi\.com\/identity\/result\/check\?[^"']+/) || [])[0]; }
  if (!finish) {
    const r0 = await req('https://account.xiaomi.com/identity/result/check?' + qs({ sid: 'xiaomiio', context, _locale: 'en_US' }));
    finish = r0.headers.get('location');
  }
  if (!finish) return { err: `Kod doğrulanamadı (${vt.replace('&&&START&&&', '').slice(0, 120)})` };
  let endUrl = finish;
  if (finish.includes('identity/result/check')) { const r = await req(finish); endUrl = r.headers.get('location'); }
  if (!endUrl) return { err: 'Auth2/end adresi bulunamadı.' };
  let r = await req(endUrl); let body = await r.text();
  if (r.status === 200 && body.includes('Xiaomi Account - Tips')) { r = await req(endUrl); body = await r.text(); }
  let ssecurity = null;
  try { ssecurity = JSON.parse(r.headers.get('extension-pragma') || '{}').ssecurity; } catch {}
  if (!ssecurity) return { err: 'ssecurity alınamadı.' };
  let sts = r.headers.get('location');
  if (!sts) { const i = body.indexOf('https://sts.api.io.mi.com/sts'); if (i >= 0) sts = body.slice(i, body.indexOf('"', i)); }
  if (!sts) return { err: 'STS adresi bulunamadı.' };
  await req(sts, {}, true);
  const serviceToken = JAR.get('serviceToken');
  if (!serviceToken) return { err: 'serviceToken alınamadı (2FA sonrası).' };
  return { ok: { userId: String(JAR.get('userId') || ''), ssecurity, serviceToken } };
}

async function login(user, pw) {
  JAR.set('sdkVersion', 'accountsdk-18.8.15'); JAR.set('deviceId', deviceId); JAR.set('userId', user);
  const r1 = await req('https://account.xiaomi.com/pass/serviceLogin?sid=xiaomiio&_json=true');
  const j1 = parseXJson(await r1.text());
  const r2 = await req('https://account.xiaomi.com/pass/serviceLoginAuth2?' + qs({ sid: 'xiaomiio', hash: md5(pw).toString('hex').toUpperCase(), callback: 'https://sts.api.io.mi.com/sts', qs: '%3Fsid%3Dxiaomiio%26_json%3Dtrue', user, _sign: j1._sign || '', _json: 'true' }), { method: 'POST' });
  const j2 = parseXJson(await r2.text());
  if (j2.captchaUrl) return { err: 'Xiaomi resimli doğrulama (captcha) istiyor; birkaç saat sonra tekrar dene.' };
  if (!j2.ssecurity && j2.notificationUrl) return twoFa(j2.notificationUrl);
  if (!j2.ssecurity) return { err: `Giriş başarısız (kod ${j2.code}, ${j2.desc || ''}) — e-posta/şifre yanlış olabilir.` };
  const r3 = await req(j2.location, {}, true);
  const st = JAR.get('serviceToken');
  if (!st) return { err: 'serviceToken alınamadı.' };
  return { ok: { userId: String(j2.userId), ssecurity: j2.ssecurity, serviceToken: st } };
}

// ---------- miIO yerel ----------
function miio(ip, tokenHex, method, params) {
  return new Promise((resolve) => {
    const token = Buffer.from(tokenHex, 'hex'); const key = md5(token); const iv = md5(Buffer.concat([key, token]));
    const sock = dgram.createSocket('udp4'); let stage = 0; let did, stamp;
    const done = (v) => { try { sock.close(); } catch {} resolve(v); };
    const timer = setTimeout(() => done({ error: 'zaman aşımı' }), 5000);
    sock.on('message', (m) => {
      if (stage === 0) {
        did = m.readUInt32BE(8); stamp = m.readUInt32BE(12); stage = 1;
        const c = crypto.createCipheriv('aes-128-cbc', key, iv);
        const enc = Buffer.concat([c.update(JSON.stringify({ id: 1, method, params })), c.final()]);
        const hd = Buffer.alloc(32); hd.writeUInt16BE(0x2131, 0); hd.writeUInt16BE(32 + enc.length, 2); hd.writeUInt32BE(0, 4);
        hd.writeUInt32BE(did, 8); hd.writeUInt32BE(stamp + 1, 12); token.copy(hd, 16);
        const sum = md5(Buffer.concat([hd, enc])); sum.copy(hd, 16);
        sock.send(Buffer.concat([hd, enc]), 54321, ip);
      } else {
        clearTimeout(timer);
        try { const d = crypto.createDecipheriv('aes-128-cbc', key, iv); const t = Buffer.concat([d.update(m.subarray(32)), d.final()]).toString('utf8').replace(/\0+$/, ''); done(JSON.parse(t)); }
        catch (e) { done({ error: 'çözülemedi (token yanlış olabilir)' }); }
      }
    });
    const hello = Buffer.alloc(32, 0xff); hello.writeUInt16BE(0x2131, 0); hello.writeUInt16BE(32, 2);
    sock.send(hello, 54321, ip);
  });
}

// ---------- ana akış ----------
const COUNTRIES = ['de', 'sg', 'cn', 'ru', 'us', 'i2', 'tw'];
async function deviceList(c) {
  let list = [];
  try { const r = await api(c, '/home/device_list', { getVirtualModel: true, getHuamiDevices: 1, get_split_device: false, support_smart_home: true }); list = r?.result?.list || []; } catch {}
  if (list.length) return list;
  try {
    const h = await api(c, '/v2/homeroom/gethome', { fg: true, fetch_share: true, fetch_share_dev: true, limit: 300, app_ver: 7 });
    for (const home of h?.result?.homelist || []) {
      const r = await api(c, '/v2/home/home_device_list', { home_owner: Number(S.userId), home_id: Number(home.id), limit: 200, get_split_device: true, support_smart_home: true });
      list.push(...(r?.result?.device_info || []));
    }
  } catch {}
  return list;
}

const user = await ask('Mi Home e-posta / telefon / Xiaomi ID: ', false);
const pw = await ask('Mi Home şifresi (ekranda * görünür): ', true);
const L = await login(user.trim(), pw);
if (L.err) { log('\n>>> ' + L.err); process.exit(1); }
S = L.ok;
if (!/^\d+$/.test(S.userId)) log('Uyarı: sayısal kullanıcı kimliği alınamadı, cihaz listesi boş gelebilir.');
fs.writeFileSync(path.join(GIZLI, 'oturum.json'), JSON.stringify(S, null, 2));
log('\nGiriş başarılı.');

const all = {};
for (const c of COUNTRIES) {
  const list = await deviceList(c);
  if (list.length) { all[c] = list; log(`Sunucu ${c}: ${list.length} cihaz`); }
}
fs.writeFileSync(path.join(GIZLI, 'cihazlar.json'), JSON.stringify(all, null, 2));
if (!Object.keys(all).length) { log('Hiçbir sunucuda cihaz bulunamadı.'); process.exit(1); }

const now = Math.floor(Date.now() / 1000);
for (const [c, list] of Object.entries(all)) {
  log(`\n=== Sunucu ${c} ===`);
  for (const d of list) log(`- ${d.name} | model ${d.model} | did ${d.did} | ip ${d.localip || '-'} | çevrimiçi ${d.isOnline} | parent ${d.parent_id || '-'}`);

  const gws = list.filter((d) => /gateway/.test(d.model || ''));
  const sensors = list.filter((d) => /^lumi\.(sensor_(motion|magnet)|motion|magnet)/.test(d.model || ''));
  log(`\nHub: ${gws.map((g) => `${g.name} (${g.model}, ${g.localip})`).join(', ') || 'yok'}`);
  log(`Hareket/kapı sensörü: ${sensors.length}`);

  // Bulut olay geçmişi
  log('\n-- Bulut olay geçmişi (son 3 gün) --');
  for (const s of sensors) {
    const tries = [['event', 'motion'], ['event', 'open'], ['event', 'close'], ['event', 'no_close'], ['event', 'no_motion'], ['prop', 'device_log'], ['prop', 'battery'], ['prop', 'voltage']];
    for (const [type, key] of tries) {
      try {
        const r = await api(c, '/user/get_user_device_data', { did: s.did, key, type, time_start: now - 3 * 86400, time_end: now, limit: 5 });
        const arr = r?.result || [];
        if (Array.isArray(arr) && arr.length) {
          const last = arr[0];
          log(`  ${s.name} [${type}/${key}] ${arr.length} kayıt, son: ${new Date(last.time * 1000).toLocaleString('tr-TR')} değer ${String(last.value).slice(0, 60)}`);
        }
      } catch (e) { log(`  ${s.name} [${type}/${key}] hata ${e.message}`); }
      await new Promise((r) => setTimeout(r, 400));
    }
  }

  // Yerel miIO
  log('\n-- Hub yerel (miIO) testi --');
  for (const g of gws) {
    if (!g.localip || !g.token) { log(`  ${g.name}: IP/token yok`); continue; }
    const info = await miio(g.localip, g.token, 'miIO.info', []);
    log(`  miIO.info: ${info.error ? info.error : `model ${info.result?.model}, fw ${info.result?.fw_ver}`}`);
    const dl = await miio(g.localip, g.token, 'get_device_list', []);
    log(`  get_device_list: ${dl.error ? JSON.stringify(dl.error).slice(0, 80) : 'OK ' + JSON.stringify(dl.result).slice(0, 80)}`);
    for (const s of sensors.filter((x) => x.parent_id === g.did)) {
      const props = /motion/.test(s.model) ? ['voltage', 'motion_status'] : ['voltage', 'is_open'];
      const r = await miio(g.localip, g.token, 'get_device_prop_exp', [[s.did, ...props]]);
      log(`  ${s.name} ${props.join(',')}: ${r.error ? JSON.stringify(r.error).slice(0, 80) : JSON.stringify(r.result).slice(0, 80)}`);
    }
  }
}
log('\nBitti. Sonuçlar: ' + OUT);
