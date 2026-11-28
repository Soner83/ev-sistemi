// Salt okunur: Smart Life cihazlarını listeler (anahtarlar yazdırılmaz).
import { oturumOku, cihazlar } from './tuya.mjs';
const S = oturumOku();
if (!S) { console.log('oturum yok'); process.exit(1); }
for (const d of await cihazlar(S)) {
  console.log(JSON.stringify({ ev: d.ev, ad: d.name, id: d.id, kategori: d.category, urun: d.product_name, online: d.online, ip: d.ip, durum: d.status }));
}
