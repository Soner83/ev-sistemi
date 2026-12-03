// ESP32 flash yedeğini (esptool read_flash çıktısı) doğrular. Panele bağlanmaz; yalnız dosyalara bakar.
// Kullanım: node araclar/dump-dogrula.mjs yedek1.bin yedek2.bin
// Denetler: boyut 4 MB (4194304), iki okuma birebir aynı (SHA-256), ESP bootloader imzası (0xE9 @0x1000),
// bölüm tablosu imzası (0xAA 0x50 @0x8000), dosyanın boş (hep 0xFF) olmadığı.
import fs from 'node:fs';
import crypto from 'node:crypto';
const [a, b] = process.argv.slice(2);
if (!a || !b) { console.error('Kullanım: node araclar/dump-dogrula.mjs yedek1.bin yedek2.bin'); process.exit(2); }
let kalan = 0;
const t = (ad, ok, ek = '') => { console.log((ok ? '  ✓ ' : '  ✗ ') + ad + (ek ? '  ' + ek : '')); if (!ok) kalan++; };
const oku = (f) => fs.readFileSync(f);
const x = oku(a), y = oku(b);
const sha = (d) => crypto.createHash('sha256').update(d).digest('hex');
for (const [ad, d] of [[a, x], [b, y]]) {
  console.log(ad);
  t('boyut 4194304 bayt', d.length === 4194304, String(d.length));
  t('bootloader imzası 0xE9 (0x1000)', d[0x1000] === 0xE9);
  t('bölüm tablosu 0xAA50 (0x8000)', d[0x8000] === 0xAA && d[0x8001] === 0x50);
  t('hep 0xFF değil', d.some(v => v !== 0xFF));
  console.log('    SHA-256', sha(d));
}
t('iki okuma birebir AYNI', x.length === y.length && sha(x) === sha(y));
console.log(kalan ? `\nSONUÇ: ${kalan} sorun — yedek GÜVENİLİR DEĞİL, yeniden okuyun.` : '\nSONUÇ: yedek tutarlı.');
console.log('Uyarı: dosya cihaza özgü kimlik bilgisi ve Wi-Fi bilgisi içerebilir → git/paylaşım dışında tutun (nspanel/gizli/).');
process.exit(kalan ? 1 : 0);
