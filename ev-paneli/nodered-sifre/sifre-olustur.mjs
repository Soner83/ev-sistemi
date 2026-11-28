// Node-RED editör şifresini SEN belirlersin. Şifre hiçbir yere yazılmaz;
// sadece tek yönlü özeti (scrypt) xiaomi-kopru\gizli\nodered-admin.json dosyasına kaydedilir.
// Ayrıca Claude'un akış güncellemeleri için rastgele bir otomasyon anahtarı üretilir
// (xiaomi-kopru\gizli\nodered-otomasyon-token.txt).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const GIZLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'xiaomi-kopru', 'gizli');
fs.mkdirSync(GIZLI, { recursive: true });

function ask(q, hidden) {
  return new Promise((res) => {
    process.stdout.write(q);
    const stdin = process.stdin; stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
    let s = '';
    const on = (c) => {
      for (const ch of c) {
        if (ch === '\r' || ch === '\n') { stdin.setRawMode(false); stdin.pause(); stdin.removeListener('data', on); process.stdout.write('\n'); res(s); return; }
        if (ch === '\u0003') process.exit(1);
        if (ch === '\b' || ch === '\x7f') { if (s) { s = s.slice(0, -1); process.stdout.write('\b \b'); } }
        else { s += ch; process.stdout.write(hidden ? '*' : ch); }
      }
    };
    stdin.on('data', on);
  });
}

let user = (await ask('Node-RED kullanıcı adı (boş bırakırsan "admin"): ', false)).trim() || 'admin';
if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(user)) { console.log('Kullanıcı adı 3-32 karakter, sadece harf/rakam/._- olmalı.'); process.exit(1); }
const p1 = await ask('Yeni şifre (en az 8 karakter): ', true);
if (p1.length < 8) { console.log('Şifre en az 8 karakter olmalı.'); process.exit(1); }
const p2 = await ask('Şifre tekrar: ', true);
if (p1 !== p2) { console.log('Şifreler aynı değil.'); process.exit(1); }

const salt = crypto.randomBytes(16);
const hash = crypto.scryptSync(p1, salt, 64).toString('hex');
const token = crypto.randomBytes(32).toString('hex');
const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
fs.writeFileSync(path.join(GIZLI, 'nodered-admin.json'), JSON.stringify({ user, salt: salt.toString('hex'), hash, tokenHash }, null, 1));
fs.writeFileSync(path.join(GIZLI, 'nodered-otomasyon-token.txt'), token);
console.log(`\nTamam. Kullanıcı adı: ${user}. Şifreyi unutma; bir yere not et.\nBu pencereyi kapatabilirsin.`);
