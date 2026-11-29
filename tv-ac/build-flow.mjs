// Node-RED sekmesi "TV Aç": Oturma Odası TV'sini (TCL Google TV) iHost Cast kartından açar.
//   GET  /tvac/kart        2×2 Cast kartı
//   POST /tvac/api/ac      Wake-on-LAN + Cast ile uyandır (Default Media Receiver aç → hemen kapat, TV ana ekrana döner)
//   GET  /tvac/api/gunluk  son denemeler
// Kullanım: node build-flow.mjs [yukle]  → flow.json; "yukle" ile ilk kez POST /flow, sonra PUT /flow/<TAB>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const here = new URL('./', import.meta.url);
const NR = 'http://192.168.1.112:1880';
const tabDosya = new URL('tab-id.txt', here);
const TAB = existsSync(tabDosya) ? readFileSync(tabDosya, 'utf8').trim() : null;
const LIBS = [{ var: 'tls', module: 'tls' }, { var: 'http', module: 'http' }, { var: 'dgram', module: 'dgram' }, { var: 'fs', module: 'fs' }];

let n = 0;
const id = () => 'tvac' + String(++n).padStart(12, '0');
const nodes = [];
const add = (o) => { o.id = id(); if (TAB) o.z = TAB; nodes.push(o); return o.id; };

const AC = String.raw`
const MAC = '04:f4:d8:19:45:d3'; // TV Wi-Fi (wlan0)
const IP0 = '192.168.1.110';
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
function wol() {
  return new Promise((ok) => {
    const m = Buffer.from(MAC.replace(/:/g, ''), 'hex');
    const p = Buffer.concat([Buffer.alloc(6, 0xff)].concat(Array(16).fill(m)));
    const s = dgram.createSocket('udp4');
    s.on('error', () => { try { s.close(); } catch (e) {} ok(false); });
    s.bind(() => {
      s.setBroadcast(true);
      const hedef = [['192.168.1.255', 9], ['255.255.255.255', 9], ['192.168.1.255', 7]];
      let kalan = hedef.length * 3;
      for (let i = 0; i < 3; i++) for (const [a, port] of hedef) s.send(p, port, a, () => { if (--kalan === 0) { s.close(); ok(true); } });
    });
  });
}
function eureka(ip, ms) {
  return new Promise((ok) => {
    const r = http.get({ hostname: ip, port: 8008, path: '/setup/eureka_info?params=name', timeout: ms || 2500 }, (res) => {
      let b = ''; res.setEncoding('utf8'); res.on('data', (c) => b += c);
      res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok(null); } });
    });
    r.on('timeout', () => r.destroy()); r.on('error', () => ok(null));
  });
}
const tvMi = (e) => !!(e && /oturma/i.test(e.name || '') && /\btv/i.test(e.name || ''));
async function tvIp(tara) {
  const ip = flow.get('ip') || IP0;
  if (!tara) { if (tvMi(await eureka(ip))) return ip; return null; }
  let bulunan = null; const ipler = [];
  for (let i = 2; i < 255; i++) ipler.push('192.168.1.' + i);
  for (let p = 0; p < ipler.length && !bulunan; p += 40)
    await Promise.all(ipler.slice(p, p + 40).map(async (x) => { if (tvMi(await eureka(x, 1500))) bulunan = x; }));
  if (bulunan) flow.set('ip', bulunan);
  return bulunan;
}
function varint(v) { const b = []; while (v > 127) { b.push((v & 127) | 128); v >>>= 7; } b.push(v); return Buffer.from(b); }
function str(tag, s) { const v = Buffer.from(s, 'utf8'); return Buffer.concat([Buffer.from([tag]), varint(v.length), v]); }
function paket(src, dst, ns, obj) {
  const b = Buffer.concat([Buffer.from([8, 0]), str(0x12, src), str(0x1a, dst), str(0x22, ns), Buffer.from([0x28, 0]), str(0x32, JSON.stringify(obj))]);
  const l = Buffer.alloc(4); l.writeUInt32BE(b.length); return Buffer.concat([l, b]);
}
const NS = { con: 'urn:x-cast:com.google.cast.tp.connection', rcv: 'urn:x-cast:com.google.cast.receiver' };
// Cast ile uyandır: Default Media Receiver'ı aç, açılınca kapat (TV ana ekrana döner)
function castUyandir(ip) {
  return new Promise((ok) => {
    const S = 'sender-tvac'; let rest = Buffer.alloc(0), bitti = false, durdu = false;
    const son = (r) => { if (bitti) return; bitti = true; clearTimeout(t); try { sock.destroy(); } catch (e) {} ok(r); };
    const t = setTimeout(() => son({ ok: false, hata: 'zaman aşımı' }), 20000);
    const sock = tls.connect({ host: ip, port: 8009, rejectUnauthorized: false, timeout: 6000 }, () => {
      sock.write(paket(S, 'receiver-0', NS.con, { type: 'CONNECT' }));
      sock.write(paket(S, 'receiver-0', NS.rcv, { type: 'LAUNCH', appId: 'CC1AD845', requestId: 1 }));
    });
    sock.on('timeout', () => son({ ok: false, hata: 'Cast yanıt vermedi' }));
    sock.on('error', (e) => son({ ok: false, hata: 'Cast: ' + (e.code || e.message) }));
    sock.on('data', (d) => {
      rest = Buffer.concat([rest, d]);
      while (rest.length >= 4) {
        const L = rest.readUInt32BE(0); if (rest.length < 4 + L) break;
        const m = rest.slice(4, 4 + L); rest = rest.slice(4 + L);
        const i = m.indexOf('{'); if (i < 0) continue;
        let j; try { j = JSON.parse(m.slice(i).toString('utf8')); } catch (e) { continue; }
        if (j.type === 'PING') sock.write(paket(S, 'receiver-0', 'urn:x-cast:com.google.cast.tp.heartbeat', { type: 'PONG' }));
        if (j.type === 'LAUNCH_ERROR') son({ ok: false, hata: 'LAUNCH_ERROR ' + (j.reason || '') });
        const app = j.type === 'RECEIVER_STATUS' && ((j.status && j.status.applications) || []).find((a) => a.appId === 'CC1AD845');
        if (app && !durdu) { durdu = true; setTimeout(() => sock.write(paket(S, 'receiver-0', NS.rcv, { type: 'STOP', sessionId: app.sessionId, requestId: 2 })), 1500); }
        if (durdu && j.type === 'RECEIVER_STATUS' && !app) son({ ok: true });
      }
    });
  });
}
`;

// 1) POST /tvac/api/ac
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: {}, x: 640, y: 60, wires: [] });
  const fn = add({ type: 'function', name: 'TV aç', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 60, wires: [[res]], func: AC + String.raw`
if (flow.get('mesgul') && Date.now() - flow.get('mesgul') < 45000) { msg.payload = { ok: false, hata: 'zaten açılıyor' }; return msg; }
flow.set('mesgul', Date.now());
const bas = Date.now(); let sonuc;
try {
  const w = await wol();
  let ip = await tvIp(false);
  let c = ip ? await castUyandir(ip) : { ok: false, hata: 'TV bulunamadı' };
  // Uykudaysa Wi-Fi uyanana kadar bekle, birkaç kez yeniden dene (gerekirse ağı tara)
  for (let k = 0; !c.ok && k < 4; k++) {
    await bekle(3000); if (k === 1) await wol();
    ip = (await tvIp(false)) || (k >= 1 ? await tvIp(true) : null);
    if (ip) c = await castUyandir(ip);
  }
  sonuc = { ok: c.ok, hata: c.ok ? null : c.hata, ip, wol: w, sure: Date.now() - bas };
} catch (e) { sonuc = { ok: false, hata: String(e.message || e).slice(0, 80) }; }
finally { flow.set('mesgul', 0); }
const g = flow.get('gunluk') || []; g.unshift(Object.assign({ zaman: new Date().toISOString(), kim: msg.req && msg.req.ip }, sonuc)); flow.set('gunluk', g.slice(0, 15));
node.status({ fill: sonuc.ok ? 'green' : 'red', shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + ' ' + (sonuc.ok ? 'açıldı' : sonuc.hata) });
msg.payload = sonuc; return msg;` });
  add({ type: 'http in', name: 'POST /tvac/api/ac', url: '/tvac/api/ac', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 60, wires: [[fn]] });
}
// 2) Kart sayfası
{
  const html = readFileSync(new URL('kart.html', here), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 640, y: 120, wires: [] });
  const fn = add({ type: 'function', name: 'kart', outputs: 1, x: 400, y: 120, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /tvac/kart', url: '/tvac/kart', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 120, wires: [[fn]] });
}
// 3) Günlük
{
  const res = add({ type: 'http response', name: 'json', statusCode: '', headers: {}, x: 640, y: 180, wires: [] });
  const fn = add({ type: 'function', name: 'günlük', outputs: 1, x: 400, y: 180, wires: [[res]], func: "msg.payload = { ip: flow.get('ip') || null, gunluk: flow.get('gunluk') || [], kart: flow.get('kart') || null }; return msg;" });
  add({ type: 'http in', name: 'GET /tvac/api/gunluk', url: '/tvac/api/gunluk', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 180, wires: [[fn]] });
}
// 4) iHost UI kartı "OTURMA ODASI TV" (bir kez; aynı adresli kart varsa yenisini açmaz)
{
  const fn = add({ type: 'function', name: 'Cast kartı oluştur', libs: LIBS, outputs: 0, x: 400, y: 240, wires: [], func: String.raw`
const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
const cagir = (method, govde) => new Promise((ok, red) => {
  const s = govde ? JSON.stringify(govde) : null;
  const r = http.request({ hostname: '192.168.1.112', port: 80, path: '/open-api/v1/rest/ui/cards', method, timeout: 15000,
    headers: Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, s ? { 'Content-Length': Buffer.byteLength(s) } : {}) }, (res) => {
    let b = ''; res.on('data', (d) => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ ham: b.slice(0, 200) }); } });
  });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); if (s) r.write(s); r.end();
});
const yol = '/tvac/kart', SRC = 'http://192.168.1.112:1880' + yol;
const liste = await cagir('GET');
const kartlar = (liste && liste.data && (liste.data.card_list || liste.data.cards || liste.data)) || [];
const k = (Array.isArray(kartlar) ? kartlar : []).find((x) => JSON.stringify(x).includes(yol + '"'));
if (k) { flow.set('kart', { durum: 'zaten var', id: k.id || k.card_id }); return null; }
const r = await cagir('POST', { label: 'OTURMA ODASI TV',
  web_settings: { default: '1×1', dimensions: [{ size: '1×1', src: SRC }], drawer_component: { src: SRC } },
  cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src: SRC }] } });
flow.set('kart', { durum: r && r.error === 0 ? 'oluşturuldu' : 'hata', id: r && r.data && (r.data.id || r.data.card_id), yanit: JSON.stringify(r).slice(0, 200) });
return null;` });
  add({ type: 'inject', name: 'bir kez', props: [], repeat: '', crontab: '', once: true, onceDelay: '5', topic: '', x: 150, y: 240, wires: [[fn]] });
}

const flow = { label: 'TV Aç', info: 'Oturma Odası TV (TCL) açma kartı: Wake-on-LAN + Cast. Kaynak: tv-ac\\\\', nodes };
if (TAB) flow.id = TAB;
writeFileSync(new URL('flow.json', here), JSON.stringify(flow, null, 1));
console.log('flow.json:', nodes.length, 'düğüm, sekme', TAB ?? '(yeni)');

if (process.argv[2] === 'yukle') {
  const tok = readFileSync(new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', import.meta.url), 'utf8').trim();
  const r = await fetch(NR + (TAB ? '/flow/' + TAB : '/flow'), {
    method: TAB ? 'PUT' : 'POST',
    headers: { 'content-type': 'application/json', 'x-otomasyon-token': tok, 'Node-RED-Deployment-Type': 'flows' },
    body: JSON.stringify(flow) });
  const g = await r.text();
  console.log('Node-RED:', r.status, g.slice(0, 200));
  if (r.ok && !TAB) { const yeni = JSON.parse(g).id; writeFileSync(tabDosya, yeni); console.log('sekme id:', yeni); }
}
