// Evde kimse var mı? — SAF mantık (modem okuma ve eylem dışarıda; test.mjs sınar).
// Kaynak: modemin bağlı cihaz listesi (DEV2_HOST_ENTRY). Seçilen telefonlardan en az biri bağlıysa "evde".
//   • GELİŞ  : durum "dışarıda" iken bir telefon görülünce → Çıkış/Geliş'in Geliş modu (alarm kapanır, kameralar kapanır, akşam hol ışığı)
//   • ÇIKIŞ  : tüm telefonlar 10 dk kesintisiz görünmezse → Çıkış modu. Ayrı anahtar (varsayılan KAPALI), yalnız gündüz, yalnız "evde" durumundayken
// Telefon uykuya geçip Wi-Fi'dan düşünce yanlış "çıktı" demesin diye: gece (23:30–06:30) "dışarıda" kararı verilmez,
// son 3 saatte Geliş düğmesine basıldıysa otomatik Çıkış yapılmaz, her yön için bekleme süresi vardır.
var KV = {
  CIKIS_BEKLE_DK: 10, GUNDUZ_BAS: '08:30', GUNDUZ_SON: '21:30', DISARI_YASAK_BAS: '23:30', DISARI_YASAK_SON: '06:30',
  GELIS_ARA_DK: 30, CIKIS_ARA_DK: 60, GELIS_KORUMA_SA: 3,
  mac: function (s) { s = String(s || '').toUpperCase().replace(/[^0-9A-F]/g, ''); return s.length === 12 ? s.match(/../g).join(':') : ''; },
  dogru: function (v) { return v === true || v === 1 || /^(1|true|yes|active|up|online)$/i.test(String(v)); },
  // Modem satırlarından {mac, ad, ip, aktif}: alan adları bilinmiyorsa tahmin eder (alanlar ile elle verilebilir)
  cihazlar: function (liste, alanlar) {
    alanlar = alanlar || {}; var out = [];
    (Array.isArray(liste) ? liste : []).forEach(function (r) {
      if (!r || typeof r !== 'object') return;
      var k = Object.keys(r), bul = function (ad, re) { return ad && ad in r ? ad : k.filter(function (x) { return re.test(x); })[0]; };
      var km = bul(alanlar.mac, /^(phys|mac|hwaddr|chaddr)/i) || k.filter(function (x) { return /mac|phys|hwaddr|chaddr/i.test(x); })[0];
      var m = KV.mac(r[km]); if (!m) return;
      var ka = bul(alanlar.aktif, /^(active|online|status|state)$/i), kh = bul(alanlar.ad, /^(host.?name|name|alias)/i), ki = bul(alanlar.ip, /^(ip.?addr|ip$|ipv4)/i);
      out.push({ mac: m, ad: (kh && r[kh]) || '', ip: (ki && r[ki]) || '', aktif: ka ? KV.dogru(r[ka]) : false });
    });
    return out;
  },
  dk: function (s) { var p = String(s).split(':'); return Number(p[0]) * 60 + Number(p[1]); },
  aralik: function (dkNow, bas, son) { var b = KV.dk(bas), e = KV.dk(son); return b <= e ? dkNow >= b && dkNow <= e : dkNow >= b || dkNow <= e; },
  // g = { durum, telefonlar:[mac...], liste:[{mac,aktif}] | null (okunamadı), simdi, dkGun (İstanbul dakika), cikisGelis:{mod,zaman}|null }
  karar: function (g) {
    var d = JSON.parse(JSON.stringify(g.durum || {})), mod = d.mod || 'kuru', simdi = g.simdi;
    var bos = function (not) { return { durum: d, eylem: null, not: not }; };
    if (!g.liste) { d.okumaHata = (d.okumaHata || 0) + 1; return bos(d.okumaHata >= 5 ? 'modem okunamıyor (' + d.okumaHata + ' kez)' : null); }
    d.okumaHata = 0;
    var tel = (g.telefonlar || []).map(KV.mac).filter(Boolean);
    if (!tel.length) return bos('telefon seçilmedi');
    var gorulen = g.liste.filter(function (c) { return c.aktif && tel.indexOf(KV.mac(c.mac)) >= 0; }).map(function (c) { return KV.mac(c.mac); });
    d.gorulen = gorulen;
    if (gorulen.length) d.sonGorulen = simdi;
    if (mod === 'kapali') return bos(null);
    var uygula = mod === 'acik', ne;
    if (gorulen.length) {                                                    // evde
      var onceki = d.kimde; d.kimde = 'evde';
      if (onceki === 'disarida') {
        if (d.sonGelis && simdi - d.sonGelis < KV.GELIS_ARA_DK * 60000) return bos('Geliş: bekleme süresinde');
        d.sonGelis = simdi; ne = 'telefon bağlandı (' + gorulen.length + '), dışarıdaydı → GELİŞ';
        return { durum: d, eylem: uygula ? 'gelis' : null, not: (uygula ? '' : 'DENEME — yapardı: ') + ne };
      }
      if (!onceki) return bos('ilk okuma: evde');
      return bos(null);
    }
    // kimse görünmüyor
    if (!d.sonGorulen) { d.sonGorulen = simdi; return bos('ilk okuma: telefon görünmüyor, sayaç başladı'); }
    var gec = (simdi - d.sonGorulen) / 60000;
    if (d.kimde === 'disarida' || gec < KV.CIKIS_BEKLE_DK) return bos(null);
    if (KV.aralik(g.dkGun, KV.DISARI_YASAK_BAS, KV.DISARI_YASAK_SON)) return bos('gece: dışarıda kararı verilmez (telefonlar uyuyor olabilir)');
    d.kimde = 'disarida';                                                    // gece dışında 10 dk görünmeyen = dışarıda (yalnız durum; eylem ayrı)
    ne = 'tüm telefonlar ' + Math.round(gec) + ' dk görünmüyor → ÇIKIŞ';
    if (!d.cikis) return bos('dışarıda sayıldı (otomatik Çıkış kapalı, yalnız Geliş izlenecek)');
    if (!KV.aralik(g.dkGun, KV.GUNDUZ_BAS, KV.GUNDUZ_SON)) return bos('Çıkış: gündüz penceresi dışında, yapılmadı');
    var cg = g.cikisGelis; if (cg && cg.mod === 'gelis' && simdi - cg.zaman < KV.GELIS_KORUMA_SA * 3600000) return bos('Çıkış: son ' + KV.GELIS_KORUMA_SA + ' saatte Geliş basılmış, yapılmadı');
    if (d.sonCikis && simdi - d.sonCikis < KV.CIKIS_ARA_DK * 60000) return bos('Çıkış: bekleme süresinde');
    d.sonCikis = simdi;
    return { durum: d, eylem: uygula ? 'cikis' : null, not: (uygula ? '' : 'DENEME — yapardı: ') + ne };
  },
};
if (typeof module !== 'undefined') module.exports = KV;
