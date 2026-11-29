// Google TV kumanda eşleşmesi (bir kez). TV'de 6 haneli kod çıkar; kod gizli\kod.txt dosyasına yazılınca gönderilir.
// Kullanım: node esles.mjs <tv-ip>
import tls from 'node:tls';
import crypto from 'node:crypto';
import { readFileSync, existsSync, unlinkSync } from 'node:fs';

const ip = process.argv[2] || '192.168.1.110';
const g = new URL('gizli/', import.meta.url);
const key = readFileSync(new URL('istemci.key', g)), cert = readFileSync(new URL('istemci.crt', g));
const kodDosya = new URL('kod.txt', g);
if (existsSync(kodDosya)) unlinkSync(kodDosya);

const varint = (n) => { const b = []; while (n > 127) { b.push((n & 127) | 128); n >>>= 7; } b.push(n); return Buffer.from(b); };
const vi = (f, v) => Buffer.concat([varint(f << 3), varint(v)]);
const by = (f, b) => { b = Buffer.isBuffer(b) ? b : Buffer.from(b); return Buffer.concat([varint((f << 3) | 2), varint(b.length), b]); };
function coz(buf) { const o = {}; let i = 0; const rv = () => { let r = 0, s = 0, c; do { c = buf[i++]; r += (c & 127) * 2 ** s; s += 7; } while (c & 128); return r; };
  while (i < buf.length) { const k = rv(), f = k >> 3, t = k & 7; let v; if (t === 0) v = rv(); else if (t === 2) { const l = rv(); v = buf.slice(i, i + l); i += l; } else throw new Error('tip ' + t); (o[f] ??= []).push(v); } return o; }
const dis = (alan) => Buffer.concat([vi(1, 2), vi(2, 200), alan]);
const enc = by(1, Buffer.concat([vi(1, 3), vi(2, 6)])); // HEX, 6 hane

const sock = tls.connect({ host: ip, port: 6467, key, cert, rejectUnauthorized: false }, () => {
  console.log('bağlandı'); yolla(dis(by(10, Buffer.concat([by(1, 'atvremote'), by(2, 'iHost')]))));
});
const yolla = (m) => sock.write(Buffer.concat([varint(m.length), m]));
let rest = Buffer.alloc(0), adim = 0;
sock.on('data', (d) => {
  rest = Buffer.concat([rest, d]);
  while (rest.length) {
    let i = 0, l = 0, s = 0, c; do { c = rest[i++]; l += (c & 127) << s; s += 7; } while (c & 128 && i < rest.length);
    if (rest.length < i + l) break;
    const m = coz(rest.slice(i, i + l)); rest = rest.slice(i + l);
    console.log('gelen', Object.keys(m).join(','), 'durum', m[2] && m[2][0]);
    if (m[2] && m[2][0] !== 200) { console.log('HATA durum', m[2][0]); process.exit(1); }
    if (m[11]) yolla(dis(by(20, Buffer.concat([enc, vi(3, 1)]))));
    else if (m[20]) yolla(dis(by(30, Buffer.concat([enc, vi(2, 1)]))));
    else if (m[31]) { console.log('TV KODU GÖSTERİYOR, gizli/kod.txt bekleniyor'); kodBekle(); }
    else if (m[41]) { console.log('EŞLEŞME TAMAM'); sock.end(); process.exit(0); }
  }
});
sock.on('error', (e) => { console.log('hata', e.message); process.exit(1); });
function kodBekle() {
  const t = setInterval(() => {
    if (!existsSync(kodDosya)) return;
    const kod = readFileSync(kodDosya, 'utf8').trim().toUpperCase(); if (!/^[0-9A-F]{6}$/.test(kod)) return;
    clearInterval(t);
    const pc = crypto.createPublicKey(cert).export({ format: 'jwk' });
    const sv = sock.getPeerCertificate();
    let sm = Buffer.from(sv.modulus, 'hex'); while (sm[0] === 0) sm = sm.slice(1);
    let se = BigInt(sv.exponent).toString(16); if (se.length % 2) se = '0' + se;
    const h = crypto.createHash('sha256').update(Buffer.from(pc.n, 'base64url')).update(Buffer.from(pc.e, 'base64url'))
      .update(sm).update(Buffer.from(se, 'hex')).update(Buffer.from(kod.slice(2), 'hex')).digest();
    if (h[0] !== parseInt(kod.slice(0, 2), 16)) console.log('UYARI: kod denetimi tutmadı, yine de gönderiliyor');
    yolla(dis(by(40, by(1, h))));
  }, 500);
  setTimeout(() => { console.log('kod gelmedi, çıkılıyor'); process.exit(2); }, 600000);
}
