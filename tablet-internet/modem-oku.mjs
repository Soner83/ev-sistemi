// Modemden salt okuma (TP-Link EX520v): node modem-oku.mjs <sayfa|islem> ...  (MK ortam değişkeni: kullanıcı\nşifre)
// ornek: io /cgi/log cikti.txt   |   sayfa /main/syslog.htm   |   islem gl DEV2_SYSLOG_CFG   |   cgi /cgi/syslog
import fs from 'fs'; import http from 'http'; import crypto from 'crypto';
const src = fs.readFileSync(new URL('./build-flow.mjs', import.meta.url), 'utf8');
const kod = src.slice(src.indexOf('function istek('), src.indexOf('// Tek seferde'));
const Modem = new Function('http', 'crypto', 'PROFIL', kod + '\nreturn Modem;')(http, crypto, 'huuuu');
const [kullanici, ...s] = process.env.MK.split('\n');
const m = new Modem();
await m.giris({ kullanici, sifre: s.join('\n') });
try {
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; ) {
    const t = a[i++];
    if (t === 'sayfa') { const y = a[i++]; console.log('=== sayfa', y); console.log(await m.http(y, null, true)); }
    else if (t === 'io') { const y = a[i++]; const b = (await m.http(y, null, true)).trim(); let d; try { d = m.aes(false, Buffer.from(b, 'base64')).toString('utf8'); } catch (e) { d = b; } fs.writeFileSync(a[i++], d); console.log('=== io', y, d.length, 'harf'); }
    else if (t === 'islem') { const op = a[i++], oid = a[i++]; console.log('=== islem', op, oid); try { console.log(JSON.stringify(await m.islem(op, oid), null, 1)); } catch (e) { console.log('HATA', e.message); } }
    else if (t === 'cgi') { const y = a[i++]; console.log('=== cgi', y); console.log(await m.gonder(JSON.stringify({ data: { stack: '0,0,0,0,0,0', pstack: '0,0,0,0,0,0' }, operation: 'cgi', oid: y }) + '\r\n', false)); }
  }
} finally { await m.cikis(); }
