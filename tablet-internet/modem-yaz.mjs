// Modeme tek bir yazma işlemi (TP-Link EX520v). Dikkatli kullan, önce yedek al.
// Kullanım (PowerShell): .\modem-yaz.ps1 <islem> <OID> '<json>'
// ör: so DEV2_ADT_WIFI_COMMON '{"stack":"2,0,0,0,0,0","channel":"36"}'
//     ao DEV2_DHCPV4_POOL_STATICADDR '{"pstack":"1,0,0,0,0,0","chaddr":"AA:BB:..","yiaddr":"192.168.1.x","enable":"1"}'
import fs from 'fs'; import http from 'http'; import crypto from 'crypto';
const src = fs.readFileSync(new URL('./build-flow.mjs', import.meta.url), 'utf8');
const kod = src.slice(src.indexOf('function istek('), src.indexOf('// Tek seferde'));
const Modem = new Function('http', 'crypto', 'PROFIL', kod + '\nreturn Modem;')(http, crypto, 'huuuu');
const [kullanici, ...s] = process.env.MK.split('\n');
const [op, oid, json] = process.argv.slice(2);
const m = new Modem();
await m.giris({ kullanici, sifre: s.join('\n') });
try { console.log('=== yaz', op, oid); console.log(JSON.stringify(await m.islem(op, oid, JSON.parse(json)), null, 1)); }
catch (e) { console.log('HATA', e.message); }
finally { try { await m.cikis(); } catch (e) {} }
