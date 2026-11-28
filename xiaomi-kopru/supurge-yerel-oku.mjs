// Üst Kat süpürgeden ev ağı üzerinden (miIO) SALT OKUNUR özellik okur. Gizli bilgi basmaz.
// Kullanım: node supurge-yerel-oku.mjs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dgram from 'node:dgram';
import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url));
const ALL = JSON.parse(fs.readFileSync(path.join(DIR, 'gizli', 'cihazlar.json'), 'utf8'));
const dev = ALL.sg.find((d) => d.did === '1171638380');
const md5 = (s) => crypto.createHash('md5').update(s).digest();
function miio(method, params) {
  return new Promise((resolve) => {
    const token = Buffer.from(dev.token, 'hex'); const key = md5(token); const iv = md5(Buffer.concat([key, token]));
    const sock = dgram.createSocket('udp4'); let stage = 0;
    const done = (v) => { try { sock.close(); } catch {} resolve(v); };
    const t = setTimeout(() => done({ error: 'zaman aşımı' }), 5000);
    sock.on('message', (m) => {
      if (stage === 0) { stage = 1; const did = m.readUInt32BE(8), stamp = m.readUInt32BE(12);
        const c = crypto.createCipheriv('aes-128-cbc', key, iv); const enc = Buffer.concat([c.update(JSON.stringify({ id: Date.now() % 100000, method, params })), c.final()]);
        const hd = Buffer.alloc(32); hd.writeUInt16BE(0x2131, 0); hd.writeUInt16BE(32 + enc.length, 2); hd.writeUInt32BE(did, 8); hd.writeUInt32BE(stamp + 1, 12); token.copy(hd, 16);
        md5(Buffer.concat([hd, enc])).copy(hd, 16); sock.send(Buffer.concat([hd, enc]), 54321, dev.localip);
      } else { clearTimeout(t); try { const d = crypto.createDecipheriv('aes-128-cbc', key, iv); done(JSON.parse(Buffer.concat([d.update(m.subarray(32)), d.final()]).toString('utf8').replace(/\0+$/, ''))); } catch { done({ error: 'çözülemedi' }); } }
    });
    const h = Buffer.alloc(32, 0xff); h.writeUInt16BE(0x2131, 0); h.writeUInt16BE(32, 2); sock.send(h, 54321, dev.localip);
  });
}
const p = (s, q) => ({ did: `${s}.${q}`, siid: s, piid: q });
// İsteğe bağlı deneme yazması: node supurge-yerel-oku.mjs set <siid> <piid> <değer>
if (process.argv[2] === 'set') {
  const [s, q, v] = process.argv.slice(3).map(Number);
  console.log('set', JSON.stringify(await miio('set_properties', [{ ...p(s, q), value: v }])));
  await new Promise((r) => setTimeout(r, 2000));
}
// Tüm okunabilir özelliklerin anlık görüntüsü: node supurge-yerel-oku.mjs anlik <dosya.json>
if (process.argv[2] === 'anlik') {
  const spec = await (await fetch('https://miot-spec.org/miot-spec-v2/instance?type=urn:miot-spec-v2:device:vacuum:0000A006:xiaomi-ov51gl:1')).json();
  const list = [];
  for (const s of spec.services) for (const q of s.properties || []) if ((q.access || []).includes('read')) list.push(p(s.iid, q.iid));
  const out = {};
  for (let i = 0; i < list.length; i += 8) {
    const r = await miio('get_properties', list.slice(i, i + 8));
    for (const x of (r.result || [])) if (x.code === 0) out[x.siid + '/' + x.piid] = x.value;
  }
  fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
  console.log('okunan özellik:', Object.keys(out).length, '/', list.length);
  process.exit(0);
}
// İki görüntüyü karşılaştır: node supurge-yerel-oku.mjs fark <eski.json> <yeni.json>
if (process.argv[2] === 'fark') {
  const a = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), b = JSON.parse(fs.readFileSync(process.argv[4], 'utf8'));
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) console.log(k, ':', JSON.stringify(a[k]).slice(0, 300), '→', JSON.stringify(b[k]).slice(0, 300));
  process.exit(0);
}
const r = await miio('get_properties', [p(2, 2), p(2, 9), p(3, 1), p(2, 4)]);
console.log(JSON.stringify(r.error ?? r.result));
