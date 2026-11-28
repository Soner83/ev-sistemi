// "huuuu" profiline cihaz ekler / listeler (TP-Link EX520v).
// Kullanim (PowerShell): .\cihaz-ekle.ps1 [MAC "Ad" [Tur]]   — arg yoksa sadece listeler.
// Modem yontemi: operation "ao", oid DEV2_PC_PROFILE_DEVICE, pstack = profilin stack'i.
import fs from 'fs'; import http from 'http'; import crypto from 'crypto';
const src = fs.readFileSync(new URL('./build-flow.mjs', import.meta.url), 'utf8');
const kod = src.slice(src.indexOf('function istek('), src.indexOf('// Tek seferde'));
const PROFIL = (fs.existsSync(new URL('./profil.txt', import.meta.url)) ? fs.readFileSync(new URL('./profil.txt', import.meta.url), 'utf8').trim() : '') || 'huuuu';
const Modem = new Function('http', 'crypto', 'PROFIL', kod + '\nreturn Modem;')(http, crypto, PROFIL);
const [kullanici, ...s] = process.env.MK.split('\n');
const [mac, ad, tur] = process.argv.slice(2);
const m = new Modem();
await m.giris({ kullanici, sifre: s.join('\n') });
try {
  const p = await m.profil();
  if (mac) {
    const MAC = mac.toUpperCase();
    const l = await m.islem('gl', 'DEV2_PC_PROFILE_DEVICE');
    if (l.some((d) => d.deviceMac === MAC)) console.log('Zaten profilde:', MAC);
    else { await m.islem('ao', 'DEV2_PC_PROFILE_DEVICE', { pstack: p.stack, deviceMac: MAC, entryName: ad || MAC, clientType: tur || '' }); console.log('Eklendi:', MAC, ad || ''); }
  }
  for (const d of await m.islem('gl', 'DEV2_PC_PROFILE_DEVICE')) if (d.stack.startsWith(p.stack.split(',')[0] + ',')) console.log(d.deviceMac, d.entryName.trim());
  console.log('Profil', PROFIL, 'internet:', p.status === '1' ? 'açık' : 'kesik');
} finally { await m.cikis(); }
