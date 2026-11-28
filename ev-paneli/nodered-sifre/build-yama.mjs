// GEÇİCİ Node-RED akışı: /data/settings.js'i inceler ve editör şifresi (adminAuth) ekler.
// İş bitince bu akış silinir (DELETE /flow/<id>).
// GET  /yama/nr-ayar  → durum (içerik göstermez)
// POST /yama/nr-ayar  → {user, salt, hash, tokenHash} ile adminAuth ekler (önce yedek alır, sözdizimini dener)
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const TAB = 'nryama00tab00001';
const LIBS = [{ var: 'fs', module: 'fs' }, { var: 'vm', module: 'vm' }, { var: 'path', module: 'path' }, { var: 'os', module: 'os' }, { var: 'crypto', module: 'crypto' }];
const LAN = `const ip = String((msg.req && msg.req.ip) || '');
if (!/^(::ffff:)?192\\.168\\.1\\.\\d{1,3}$/.test(ip)) { msg.statusCode = 403; msg.payload = { ok: false }; return msg; }`;

const CHECK = `${LAN}
const F = '/data/settings.js';
let s = ''; try { s = fs.readFileSync(F, 'utf8'); } catch (e) { msg.payload = { var: false, hata: e.message }; return msg; }
const lines = s.split('\\n');
msg.payload = {
  var: true, boyut: s.length,
  moduleExports: /module\\.exports\\s*=\\s*\\{/.test(s),
  adminAuthAktif: /^\\s*adminAuth\\s*:/m.test(s),
  httpNodeAuthAktif: /^\\s*httpNodeAuth\\s*:/m.test(s),
  adminAuthSatirlari: lines.map((l, i) => [i + 1, l]).filter(([i, l]) => /adminAuth|httpNodeAuth|credentialSecret/.test(l)).map(([i, l]) => i + ': ' + l.trim().slice(0, 60)),
  yedekler: fs.readdirSync('/data').filter((f) => f.startsWith('settings.js.yedek'))
};
return msg;`;

const APPLY = `${LAN}
const F = '/data/settings.js';
const b = msg.payload || {};
if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(b.user || '') || !/^[0-9a-f]{32}$/.test(b.salt || '') || !/^[0-9a-f]{128}$/.test(b.hash || '') || !/^[0-9a-f]{64}$/.test(b.tokenHash || '')) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'gecersiz veri' }; return msg; }
const s = fs.readFileSync(F, 'utf8');
if (/^\\s*adminAuth\\s*:/m.test(s)) { msg.statusCode = 409; msg.payload = { ok: false, hata: 'adminAuth zaten var' }; return msg; }
if (!/module\\.exports\\s*=\\s*\\{/.test(s)) { msg.statusCode = 500; msg.payload = { ok: false, hata: 'module.exports bulunamadi' }; return msg; }
const U = JSON.stringify(b.user);
const block = [
  '    // Ev Paneli yamasi (' + new Date().toISOString() + '): editor sifresi (scrypt) + otomasyon token (x-otomasyon-token)',
  '    adminAuth: {',
  '        type: "credentials",',
  '        users: function (username) { return Promise.resolve(username === ' + U + ' ? { username: ' + U + ', permissions: "*" } : null); },',
  '        authenticate: function (username, password) {',
  '            const c = require("crypto");',
  '            if (username !== ' + U + ' || typeof password !== "string") return Promise.resolve(null);',
  '            const h = c.scryptSync(password, Buffer.from("' + b.salt + '", "hex"), 64);',
  '            return Promise.resolve(c.timingSafeEqual(h, Buffer.from("' + b.hash + '", "hex")) ? { username: ' + U + ', permissions: "*" } : null);',
  '        },',
  '        tokens: function (token) {',
  '            const h = require("crypto").createHash("sha256").update(String(token || "")).digest("hex");',
  '            return Promise.resolve(h === "' + b.tokenHash + '" ? { username: "otomasyon", permissions: "*" } : null);',
  '        },',
  '        tokenHeader: "x-otomasyon-token"',
  '    },',
].join('\\n');
const out = s.replace(/module\\.exports\\s*=\\s*\\{/, (m) => m + '\\n' + block);
// Deneme: dosyayı ayrı bir ortamda çalıştır, adminAuth doğru kurulmuş mu?
try {
  const mod = { exports: {} };
  vm.runInNewContext(out, { module: mod, exports: mod.exports, require: (m) => ({ path, os, fs, crypto }[String(m).replace(/^node:/, '')] || {}), process: { env: {} }, console, __dirname: '/data', __filename: F, Buffer });
  const a = mod.exports.adminAuth;
  if (!a || typeof a.authenticate !== 'function' || typeof a.tokens !== 'function') throw new Error('adminAuth yapisi hatali');
} catch (e) { msg.statusCode = 500; msg.payload = { ok: false, hata: 'deneme basarisiz: ' + e.message }; return msg; }
const ts = new Date().toISOString().replace(/[:.]/g, '-');
fs.copyFileSync(F, F + '.yedek-' + ts);
fs.writeFileSync(F, out);
msg.payload = { ok: true, yedek: 'settings.js.yedek-' + ts, yeniBoyut: out.length };
return msg;`;

let n = 0; const id = () => 'nry' + String(++n).padStart(13, '0');
const nodes = [];
const add = (o) => { o.id ??= id(); o.z = TAB; nodes.push(o); return o.id; };
for (const [method, func, y] of [['get', CHECK, 60], ['post', APPLY, 140]]) {
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: { 'content-type': 'application/json' }, x: 600, y, wires: [] });
  const fn = add({ type: 'function', name: method + ' settings', func, outputs: 1, libs: LIBS, x: 400, y, wires: [[res]] });
  add({ type: 'http in', name: method.toUpperCase() + ' /yama/nr-ayar', url: '/yama/nr-ayar', method, upload: false, swaggerDoc: '', x: 170, y, wires: [[fn]] });
}
writeFileSync(join(here, 'yama-flow.json'), JSON.stringify({ id: TAB, label: 'GEÇİCİ Ayar Yaması', disabled: false, info: 'Geçici. Şifre eklendikten sonra silinecek.', nodes, configs: [] }, null, 1));
console.log('yama-flow.json yazıldı');

