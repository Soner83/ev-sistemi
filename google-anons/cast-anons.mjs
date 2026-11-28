// Minimal Cast (castv2) istemcisi: hoparlöre bir ses adresi çaldırır.
// Kullanım: node cast-anons.mjs <ip> "<metin>"
import tls from 'node:tls';

const [ip, metin] = process.argv.slice(2);
const url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=tr&q=' + encodeURIComponent(metin);

function varint(n) { const b = []; while (n > 127) { b.push((n & 127) | 128); n >>>= 7; } b.push(n); return Buffer.from(b); }
function str(tag, s) { const v = Buffer.from(s, 'utf8'); return Buffer.concat([Buffer.from([tag]), varint(v.length), v]); }
function mesaj(src, dst, ns, obj) {
  const body = Buffer.concat([Buffer.from([0x08, 0x00]), str(0x12, src), str(0x1a, dst), str(0x22, ns), Buffer.from([0x28, 0x00]), str(0x32, JSON.stringify(obj))]);
  const len = Buffer.alloc(4); len.writeUInt32BE(body.length); return Buffer.concat([len, body]);
}
function coz(buf) {
  let i = 0; const o = {};
  const rv = () => { let r = 0, s = 0, b; do { b = buf[i++]; r |= (b & 127) << s; s += 7; } while (b & 128); return r >>> 0; };
  while (i < buf.length) {
    const key = rv(), f = key >> 3, t = key & 7;
    if (t === 0) o[f] = rv(); else if (t === 2) { const l = rv(); o[f] = buf.slice(i, i + l); i += l; } else break;
  }
  return { src: o[2]?.toString(), ns: o[4]?.toString(), data: o[6] ? JSON.parse(o[6].toString()) : null };
}

const NS = { con: 'urn:x-cast:com.google.cast.tp.connection', hb: 'urn:x-cast:com.google.cast.tp.heartbeat', rcv: 'urn:x-cast:com.google.cast.receiver', media: 'urn:x-cast:com.google.cast.media' };
const S = 'sender-0';
const sock = tls.connect({ host: ip, port: 8009, rejectUnauthorized: false }, () => {
  sock.write(mesaj(S, 'receiver-0', NS.con, { type: 'CONNECT' }));
  sock.write(mesaj(S, 'receiver-0', NS.rcv, { type: 'LAUNCH', appId: 'CC1AD845', requestId: 1 }));
});
let rest = Buffer.alloc(0), yuklendi = false;
const bitir = (k) => { console.log(ip, k); sock.destroy(); process.exit(0); };
setTimeout(() => bitir('zaman aşımı'), 25000);
sock.on('data', (d) => {
  rest = Buffer.concat([rest, d]);
  while (rest.length >= 4) {
    const l = rest.readUInt32BE(0); if (rest.length < 4 + l) break;
    const m = coz(rest.slice(4, 4 + l)); rest = rest.slice(4 + l);
    if (m.ns === NS.hb && m.data?.type === 'PING') sock.write(mesaj(S, m.src, NS.hb, { type: 'PONG' }));
    if (m.data?.type === 'RECEIVER_STATUS' && !yuklendi) {
      const app = m.data.status?.applications?.find(a => a.appId === 'CC1AD845');
      if (app?.transportId) {
        yuklendi = true;
        sock.write(mesaj(S, app.transportId, NS.con, { type: 'CONNECT' }));
        sock.write(mesaj(S, app.transportId, NS.media, { type: 'LOAD', requestId: 2, autoplay: true, media: { contentId: url, contentType: 'audio/mpeg', streamType: 'BUFFERED' } }));
      }
    }
    if (m.ns === NS.media && m.data?.type === 'MEDIA_STATUS') {
      const st = m.data.status?.[0];
      if (st) console.log(ip, 'durum:', st.playerState, st.idleReason || '');
      if (st?.playerState === 'IDLE' && st.idleReason) bitir('bitti (' + st.idleReason + ')');
    }
    if (m.data?.type === 'LOAD_FAILED' || m.data?.type === 'LAUNCH_ERROR') bitir('hata: ' + JSON.stringify(m.data));
  }
});
sock.on('error', (e) => bitir('bağlantı hatası: ' + e.message));
