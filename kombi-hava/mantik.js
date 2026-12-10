// Kombi — dış havaya göre derece ayarı: SAF karar mantığı (Node-RED işlevine ve test.mjs'e aynı metin gömülür).
// Girdi : dis (°C, şimdi+3 saat ortalaması) · termo {kontrol, secenek, hedef} (Cosa köprüsünden) · durum (kalıcı) · simdi (ms) · baskin (bool: Kombi Öğren ön ısıtması sürüyor)
// Çıktı : { durum, yaz (derece | null), not (günlük satırı) }
// Kurallar (hepsi aşağıdaki sabitlerden): yalnız "Ev" (home) modunun derecesine dokunur; uyku/dışarı/özel/donma koruma ve açma-kapamaya dokunmaz.
// Elle değişiklik görülürse 3 saat bekler; sonra elle ayarı yeni taban kabul eder.
var KH = {
  BANT: [                       // dış sıcaklık bandı → tabana eklenecek derece
    { ad: 'çok soğuk', max: 0,        ofset: +1.0 },
    { ad: 'soğuk',     max: 5,        ofset: +0.5 },
    { ad: 'ılıman',    max: 12,       ofset: 0 },
    { ad: 'ılık',      max: 16,       ofset: -0.5 },
    { ad: 'sıcak',     max: Infinity, ofset: -1.0 },
  ],
  HISTEREZ: 1.0,                // bant değiştirmek için sınırı bu kadar aşmak gerekir (salınımı önler)
  EN_AZ: 18, EN_COK: 24,        // sonuç derece sınırı
  ARALIK_DK: 60,                // iki ayar arası en az süre
  DURAKLAT_SA: 3,               // elle değişiklikten sonra bekleme
  _yuv: function (x) { return Math.round(x * 10) / 10; },
  bant: function (dis, onceki) {
    var B = KH.BANT, ham = 0; while (ham < B.length - 1 && dis > B[ham].max) ham++;
    if (onceki == null || onceki < 0 || onceki >= B.length) return ham;
    if (ham > onceki) return dis >= B[onceki].max + KH.HISTEREZ ? ham : onceki;       // ısınıyor
    if (ham < onceki) return dis <= B[onceki - 1].max - KH.HISTEREZ ? ham : onceki;   // soğuyor
    return onceki;
  },
  karar: function (g) {
    var d = JSON.parse(JSON.stringify(g.durum || {})), t = g.termo || {}, simdi = g.simdi, mod = d.mod || 'kuru';
    var bos = function (not) { return { durum: d, yaz: null, not: not }; };
    if (typeof g.dis !== 'number' || !isFinite(g.dis)) return bos('hava verisi yok');
    d.bant = KH.bant(g.dis, d.bant);
    var ofset = KH.BANT[d.bant].ofset, bantAd = KH.BANT[d.bant].ad;
    if (!t || typeof t.hedef !== 'number') return bos('termostat okunamadı');
    if (g.baskin) return bos('ön ısıtma (Kombi Öğren) sürüyor, beklemede');   // başka otomasyon Ev derecesini geçici değiştirdi: elle değişiklik sanılmasın
    var uyg = (typeof d.uygulanan === 'number') ? d.uygulanan : null;
    // Kapalı: eğer daha önce kendi uyguladığımız bir ofset duruyorsa tabana geri döner (yalnız Ev modundayken yazılabilir)
    if (mod === 'kapali') {
      if (uyg != null && typeof d.taban === 'number' && t.kontrol && t.secenek === 'home' && Math.abs(t.hedef - uyg) < 0.05) {
        d.uygulanan = null; var tb = d.taban; d.taban = null; d.sonDegisim = simdi;
        return { durum: d, yaz: tb, not: 'kapatıldı: eski dereceye (' + tb + '°) dönüldü' };
      }
      if (uyg != null && !(t.secenek === 'home')) return bos('kapalı; Ev moduna dönünce eski derece geri yazılacak');
      d.uygulanan = null; d.taban = null; return bos('kapalı');
    }
    if (!t.kontrol) return bos('köprüde kontrol kapalı');
    if (t.secenek !== 'home') return bos('Ev modunda değil (' + t.secenek + '), dokunulmadı');
    if (d.duraklatBitis && simdi < d.duraklatBitis) return bos('elle değişiklik nedeniyle beklemede');
    if (uyg != null && Math.abs(t.hedef - uyg) > 0.04) {           // biz yazmadığımız bir değer: kullanıcı ya da Cosa uygulaması değiştirdi
      d.duraklatBitis = simdi + KH.DURAKLAT_SA * 3600000; d.taban = null; d.uygulanan = null;
      return bos('elle değişiklik görüldü (' + t.hedef + '°), ' + KH.DURAKLAT_SA + ' saat beklenecek');
    }
    var taban = (uyg == null) ? t.hedef : d.taban;                  // ofset yokken kullanıcının derecesi her zaman taban
    d.taban = taban;
    var istenen = (taban < KH.EN_AZ || taban > KH.EN_COK) ? taban : KH._yuv(Math.min(KH.EN_COK, Math.max(KH.EN_AZ, taban + ofset)));
    if (Math.abs(istenen - t.hedef) < 0.05) { if (uyg == null) d.taban = null; return bos('uygun (' + bantAd + ', taban ' + taban + '°, hedef ' + t.hedef + '°)'); }
    var ne = bantAd + ' hava ' + KH._yuv(g.dis) + '°: ' + t.hedef + '° → ' + istenen + '° (taban ' + taban + '°)';
    if (mod !== 'acik') return bos('DENEME — yapardı: ' + ne);
    if (d.sonDegisim && simdi - d.sonDegisim < KH.ARALIK_DK * 60000) return bos('bekleniyor (60 dk kuralı): ' + ne);
    d.sonDegisim = simdi;
    if (Math.abs(istenen - taban) < 0.05) { d.uygulanan = null; d.taban = null; } else d.uygulanan = istenen;   // tabana dönüldüyse ofset bitti
    return { durum: d, yaz: istenen, not: 'AYARLANDI: ' + ne };
  },
};
if (typeof module !== 'undefined') module.exports = KH;
