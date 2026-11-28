// Hub alarm ayarlarını SALT OKUNUR okur (yalnızca get_* komutları). Gizli bilgi basmaz.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dgram from 'node:dgram';
import { fileURLToPath } from 'node:url';
const DIR = path.dirname(fileURLToPath(import.meta.url));
const ALL = JSON.parse(fs.readFileSync(path.join(DIR, 'gizli', 'cihazlar.json'), 'utf8'));
const hub = ALL.sg.find((d) => d.model === 'lumi.gateway.mieu01');
const md5 = (s) => crypto.createHash('md5').update(s).digest();
function miio(method, params) {
  return new Promise((resolve) => {
    const token = Buffer.from(hub.token, 'hex'); const key = md5(token); const iv = md5(Buffer.concat([key, token]));
    const sock = dgram.createSocket('udp4'); let stage = 0;
    const done = (v) => { try { sock.close(); } catch {} resolve(v); };
    const t = setTimeout(() => done({ error: 'zaman aşımı' }), 4000);
    sock.on('message', (m) => {
      if (stage === 0) { stage = 1; const did = m.readUInt32BE(8), stamp = m.readUInt32BE(12);
        const c = crypto.createCipheriv('aes-128-cbc', key, iv); const enc = Buffer.concat([c.update(JSON.stringify({ id: Date.now() % 100000, method, params })), c.final()]);
        const hd = Buffer.alloc(32); hd.writeUInt16BE(0x2131, 0); hd.writeUInt16BE(32 + enc.length, 2); hd.writeUInt32BE(did, 8); hd.writeUInt32BE(stamp + 1, 12); token.copy(hd, 16);
        md5(Buffer.concat([hd, enc])).copy(hd, 16); sock.send(Buffer.concat([hd, enc]), 54321, hub.localip);
      } else { clearTimeout(t); try { const d = crypto.createDecipheriv('aes-128-cbc', key, iv); done(JSON.parse(Buffer.concat([d.update(m.subarray(32)), d.final()]).toString('utf8').replace(/\0+$/, ''))); } catch { done({ error: 'çözülemedi' }); } }
    });
    const h = Buffer.alloc(32, 0xff); h.writeUInt16BE(0x2131, 0); h.writeUInt16BE(32, 2); sock.send(h, 54321, hub.localip);
  });
}
const q = [
  ['get_arming', []], ['get_arming_time', []], ['get_alarming_volume', []], ['get_gateway_volume', []], ['get_doorbell_volume', []],
  ['get_device_prop', ['lumi.0', 'alarm_time_len']], ['get_device_prop', ['lumi.0', 'en_alarm_light']], ['get_device_prop', ['lumi.0', 'alarm_time_point']],
  ['get_alarm_event', []], ['get_lumi_bind', ['scene', 0]], ['get_lumi_bind', ['scene', 1]],
];
for (const [m, p] of q) { const r = await miio(m, p); console.log(`${m} ${JSON.stringify(p)}: ${JSON.stringify(r.error ?? r.result).slice(0, 300)}`); }
