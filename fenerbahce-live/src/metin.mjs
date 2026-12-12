const rakam = ['sıfır','bir','iki','üç','dört','beş','altı','yedi','sekiz','dokuz','on','on bir','on iki','on üç','on dört','on beş','on altı','on yedi','on sekiz','on dokuz','yirmi'];
function sayi(n) {
  n = Number(n) || 0;
  if (n <= 20) return rakam[n] || String(n);
  if (n < 100) return `${['','', 'yirmi','otuz','kırk','elli','altmış','yetmiş','seksen','doksan'][Math.floor(n / 10)]}${n % 10 ? ' ' + rakam[n % 10] : ''}`;
  return String(n);
}
export function skorOku(a, b) { return `${sayi(a)} ${sayi(b)}`; }
const ligAdi = l => ({ 'uefa.europa': 'Avrupa Ligi', 'uefa.champions': 'Şampiyonlar Ligi', 'uefa.europa.conf': 'Konferans Ligi', 'tur.1': 'Süper Lig' })[l] || 'Avrupa';
const aylar = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const gunler = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const siraSozleri = ['birinci', 'ikinci', 'üçüncü', 'dördüncü', 'beşinci', 'altıncı', 'yedinci', 'sekizinci', 'dokuzuncu', 'onuncu', 'on birinci', 'on ikinci', 'on üçüncü', 'on dördüncü', 'on beşinci', 'on altıncı', 'on yedinci', 'on sekizinci', 'on dokuzuncu', 'yirminci'];
function istanbulTarih(iso) {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  return new Date(d.getTime() + 180 * 60000);
}
export function tarihOku(iso) {
  const d = istanbulTarih(iso);
  if (!d) return '';
  const saat = sayi(d.getUTCHours()), dakika = d.getUTCMinutes();
  return `${sayi(d.getUTCDate())} ${aylar[d.getUTCMonth()]} ${gunler[d.getUTCDay()]} günü saat ${saat}${dakika ? ' ' + sayi(dakika) : ''}`;
}
function tarihTelegram(iso) {
  const d = istanbulTarih(iso);
  return d ? `${d.getUTCDate()} ${aylar[d.getUTCMonth()]} ${gunler[d.getUTCDay()]} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}` : '';
}
const dk = m => m?.dakika ? sayi(String(m.dakika).replace(/\D/g, '')) : 'on beş';
export function anonsMetni(olay) {
  const mac = olay.mac || {}, isim = olay.oyuncu || '', sk = skorOku(mac.skorEv, mac.skorDep);
  let anons = '', tel = '';
  switch (olay.tip) {
    case 'GOL_FB': anons = `GOOOL! Fenerbahçe gol attı${isim ? ', ' + isim : ''}! Skor ${sk}.`; break;
    case 'GOL_RAKIP': anons = `Rakip gol attı. Skor ${sk}.`; break;
    case 'GOL_IPTAL': anons = `Gol iptal edildi. Skor ${sk}.`; break;
    case 'SARI': anons = `Sarı kart, ${isim}.`; break;
    case 'KIRMIZI': anons = `Kırmızı kart, ${isim}.`; break;
    case 'MAC_BASLADI': anons = `Fenerbahçe maçı başladı. ${mac.ev || ''} ile ${mac.dep || ''}.`; break;
    case 'DEVRE_ARASI': anons = `İlk yarı sona erdi. Skor ${sk}.`; break;
    case 'IKINCI_YARI': anons = 'İkinci yarı başladı.'; break;
    case 'MAC_BITTI': anons = `Maç sona erdi. Skor ${sk}.`; break;
    case 'ERTELENDI': anons = 'Fenerbahçe maçı ertelendi.'; break;
    case 'IPTAL': anons = 'Fenerbahçe maçı iptal edildi.'; break;
    case 'HATIRLATMA': anons = `Fenerbahçe maçına ${dk(olay)} dakika kaldı. ${mac.ev || ''} ile ${mac.dep || ''}.`; break;
    case 'SONUC_PUAN': {
      const p = olay.puan || {}, lider = olay.lider || {}, sonraki = olay.sonrakiMac;
      const siralama = Number(p.sira) === 1 ? 'lider' : `${siraSozleri[Number(p.sira) - 1] || sayi(p.sira) + ' sırada'} sırada`;
      const tarih = sonraki ? tarihOku(sonraki.tarih) : '';
      const lig = ligAdi(mac.lig), ek = lig.endsWith('Ligi') ? "'nde" : "'de";
      anons = `${lig}${ek} Fenerbahçe ${sayi(p.puan)} puanla ${siralama}. ${sayi(p.galibiyet)} galibiyet, ${sayi(p.beraberlik)} beraberlik, ${sayi(p.maglubiyet)} mağlubiyet. Liderle puan farkı ${sayi((lider.puan || 0) - (p.puan || 0))}.${tarih ? ` ${tarih}.` : ''}`; break;
    }
    default: anons = 'Fenerbahçe maçında yeni gelişme.';
  }
  const telAnons = anons.replace('Skor ' + sk, 'Skor ' + (Number(mac.skorEv) || 0) + '-' + (Number(mac.skorDep) || 0));
  tel = `${mac.ev || 'Fenerbahçe'} - ${mac.dep || ''}
${telAnons}`;
  if (olay.tip === 'SONUC_PUAN' && olay.sonrakiMac) tel += `\nSonraki maç: ${tarihTelegram(olay.sonrakiMac.tarih)}`;
  return { anons: [...anons].slice(0, 170).join(''), telegram: tel.split('\n').slice(0, 3).join('\n') };
}
