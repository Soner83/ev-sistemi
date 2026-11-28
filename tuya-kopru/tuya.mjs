// Smart Life (Tuya) bulut istemcisi — "Kullanıcı Kodu + QR" girişi (Home Assistant'ın kullandığı yol).
// Gizli bilgiler gizli\oturum.json içinde durur; ekrana yazdırılmaz.
import crypto from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
export const GIZLI = join(here, 'gizli');
export const OTURUM = join(GIZLI, 'oturum.json');
export const CLIENT_ID = 'HA_3y9q4ak7g4ephrvke';
export const LOGIN_HOST = 'https://apigw.iotbing.com';

export function oturumOku() { return existsSync(OTURUM) ? JSON.parse(readFileSync(OTURUM, 'utf8')) : null; }
export function oturumYaz(o) { mkdirSync(GIZLI, { recursive: true }); writeFileSync(OTURUM, JSON.stringify(o, null, 1)); }

const nonce = () => { const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; let s = ''; for (let i = 0; i < 12; i++) s += a[crypto.randomInt(a.length)]; return Buffer.from(s); };
function enc(text, key) {
  const iv = nonce(); const c = crypto.createCipheriv('aes-128-gcm', Buffer.from(key), iv);
  const d = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, d, c.getAuthTag()]).toString('base64');
}
function dec(b64, key) {
  const b = Buffer.from(b64, 'base64'); const d = crypto.createDecipheriv('aes-128-gcm', Buffer.from(key), b.subarray(0, 12));
  d.setAuthTag(b.subarray(b.length - 16));
  return Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()]).toString('utf8');
}

export async function istek(S, method, path, params, body, yenileme = false) {
  if (!yenileme && S.expire - 60000 < Date.now()) await yenile(S);
  const rid = crypto.randomUUID();
  const hashKey = crypto.createHash('md5').update(rid + S.refresh_token).digest('hex');
  const secret = crypto.createHmac('sha256', rid).update(hashKey).digest('hex').slice(0, 16);
  let q = '', b = '', url = S.endpoint + path, payload;
  if (params && Object.keys(params).length) { q = enc(JSON.stringify(params), secret); url += '?encdata=' + encodeURIComponent(q); }
  if (body && Object.keys(body).length) { b = enc(JSON.stringify(body), secret); payload = JSON.stringify({ encdata: b }); }
  const h = { 'X-appKey': CLIENT_ID, 'X-requestId': rid, 'X-sid': '', 'X-time': String(Date.now()), 'X-token': S.access_token };
  const signStr = ['X-appKey', 'X-requestId', 'X-sid', 'X-time', 'X-token'].filter((k) => h[k]).map((k) => k + '=' + h[k]).join('||') + q + b;
  h['X-sign'] = crypto.createHmac('sha256', hashKey).update(signStr).digest('hex');
  if (payload) h['Content-Type'] = 'application/json';
  const r = await fetch(url, { method, headers: h, body: payload });
  const j = await r.json();
  if (!j.success) throw new Error('Tuya hata: ' + (j.code || r.status) + ' ' + (j.msg || ''));
  if (typeof j.result === 'string') { const t = dec(j.result, secret); try { j.result = JSON.parse(t); } catch { j.result = t; } }
  return j.result;
}

export async function yenile(S) {
  const r = await istek(S, 'GET', '/v1.0/m/token/' + S.refresh_token, null, null, true);
  S.access_token = r.accessToken; S.refresh_token = r.refreshToken;
  S.expire = r.expireTime > 1e11 ? r.expireTime : Date.now() + r.expireTime * 1000;
  oturumYaz(S);
}

export async function cihazlar(S) {
  const homes = await istek(S, 'GET', '/v1.0/m/life/users/homes');
  const out = [];
  for (const h of homes) {
    const ds = await istek(S, 'GET', '/v1.0/m/life/ha/home/devices', { homeId: h.ownerId });
    for (const d of ds) out.push({ ...d, ev: h.name, evId: h.ownerId });
  }
  return out;
}

export function komut(S, id, commands) { return istek(S, 'POST', '/v1.1/m/thing/' + id + '/commands', null, { commands }); }
