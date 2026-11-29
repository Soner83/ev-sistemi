// Google TV kumanda bağlantısı denemesi: node kumanda-dene.mjs <ip> [tus]   (tus: 26 = güç; verilmezse sadece durum okur)
import tls from 'node:tls';
import { readFileSync } from 'node:fs';
const [ip = '192.168.1.110', tus] = process.argv.slice(2);
const g = new URL('gizli/', import.meta.url);
const varint = (n) => { const b = []; while (n > 127) { b.push((n & 127) | 128); n >>>= 7; } b.push(n); return Buffer.from(b); };
const vi = (f, v) => Buffer.concat([varint(f << 3), varint(v)]);
const by = (f, b) => { b = Buffer.isBuffer(b) ? b : Buffer.from(b); return Buffer.concat([varint((f << 3) | 2), varint(b.length), b]); };
function coz(buf) { const o = {}; let i = 0; const rv = () => { let r = 0, s = 0, c; do { c = buf[i++]; r += (c & 127) * 2 ** s; s += 7; } while (c & 128); return r; };
  while (i < buf.length) { const k = rv(), f = k >> 3, t = k & 7; let v; if (t === 0) v = rv(); else if (t === 2) { const l = rv(); v = buf.slice(i, i + l); i += l; } else if (t === 5) { v = buf.readUInt32LE(i); i += 4; } else throw new Error('tip ' + t); (o[f] ??= []).push(v); } return o; }
const sock = tls.connect({ host: ip, port: 6466, key: readFileSync(new URL('istemci.key', g)), cert: readFileSync(new URL('istemci.crt', g)), rejectUnauthorized: false }, () => console.log('bağlandı'));
const yolla = (m) => sock.write(Buffer.concat([varint(m.length), m]));
let rest = Buffer.alloc(0), basildi = false;
sock.on('data', (d) => {
  rest = Buffer.concat([rest, d]);
  while (rest.length) {
    let i = 0, l = 0, s = 0, c; do { c = rest[i++]; l += (c & 127) << s; s += 7; } while (c & 128 && i < rest.length);
    if (rest.length < i + l) break;
    const m = coz(rest.slice(i, i + l)); rest = rest.slice(i + l);
    if (!m[8]) console.log('gelen', Object.keys(m).join(','));
    if (m[1]) yolla(by(1, Buffer.concat([vi(1, 622), by(2, Buffer.concat([by(1, 'iHost'), by(2, 'Sonoff'), vi(3, 1), by(4, '1'), by(5, 'atvremote'), by(6, '1.0.0')]))])));
    if (m[2]) yolla(by(2, vi(1, 622)));
    if (m[8]) yolla(by(9, vi(1, coz(m[8][0])[1]?.[0] ?? 0)));
    if (m[40]) {
      const acik = (coz(m[40][0])[1] || [0])[0] === 1; console.log('TV', acik ? 'AÇIK' : 'KAPALI');
      if (tus && !basildi) { basildi = true; setTimeout(() => yolla(by(10, Buffer.concat([vi(1, +tus), vi(2, 3)]))), 1500); console.log('tuş', tus); }
    }
    if (m[3]) console.log('hata', m[3][0].toString('hex'));
  }
});
sock.on('error', (e) => console.log('hata', e.message));
setTimeout(() => { sock.destroy(); process.exit(0); }, tus ? 8000 : 4000);
