// Yedek kontrolü — SAF mantık (Node-RED işlevine ve test.mjs'e aynı metin gömülür).
// PC'deki günlük yedek (oto-kopya\yedek.ps1) her çalışışında iHost'a "tamam / hata" bildirir. Bu mantık o bildirimlerin
// bayatlayıp bayatlamadığına bakar: son BAŞARILI yedek 48 saatten eskiyse (ya da hiç bildirim gelmediyse) Sahne Günlüğü'ne uyarı yazar,
// bir kez de (08:00–23:00 arası) Nest hoparlörden söyler; yedek düzelince "tekrar alınıyor" kaydı düşer.
var YK = {
  BAYAT_SA: 48,        // son başarılı yedek bu kadar saatten eskiyse uyarı
  HIC_SA: 72,          // kurulumdan beri hiç bildirim gelmediyse uyarı (PC'de yedek.ps1 güncel olmayabilir)
  DUZELDI_SA: 36,      // uyarı bu kadar saatin altına inince "düzeldi"
  ANONS_BAS: 8, ANONS_SON: 23,
  _t: function (s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); },
  saat: function (ms) { return new Date(ms + 3 * 3600000).getUTCHours(); },     // Türkiye kalıcı UTC+3
  // PC'den gelen bildirimi işle: g = {ok:bool, ad?, kb?, dugum?, hata?}
  kayit: function (durum, g, simdi) {
    if (!g || typeof g !== 'object' || typeof g.ok !== 'boolean') return { ok: false, hata: 'ok (true/false) gerekli' };
    var d = JSON.parse(JSON.stringify(durum || {}));
    d.sonDeneme = simdi;
    if (g.ok) {
      d.sonBasari = simdi; d.sonHata = null;
      d.ad = YK._t(g.ad, 60) || null;
      d.kb = typeof g.kb === 'number' && isFinite(g.kb) ? Math.round(g.kb) : null;
      d.dugum = typeof g.dugum === 'number' && isFinite(g.dugum) ? Math.round(g.dugum) : null;
    } else d.sonHata = { zaman: simdi, mesaj: YK._t(g.hata, 120) || 'bilinmeyen hata' };
    return { ok: true, durum: d };
  },
  // g = {simdi, durum} → {durum, olay: {ad, duzeldi}|null, anons: metin|null}
  karar: function (g) {
    var simdi = g.simdi, d = JSON.parse(JSON.stringify(g.durum || {}));
    if (!d.kurulum) d.kurulum = simdi;
    var u = d.uyari || { aktif: false, gun: 0, anonsBekliyor: false };
    var yas = d.sonBasari ? (simdi - d.sonBasari) / 3600000 : null, gun = yas != null ? Math.floor(yas / 24) : 0;
    var bayat = yas != null ? yas >= YK.BAYAT_SA : (simdi - d.kurulum) / 3600000 >= YK.HIC_SA;
    var olay = null, anons = null;
    var ad = yas != null ? 'YEDEK ' + gun + ' GÜNDÜR ALINAMADI' : 'YEDEK BİLDİRİMİ HİÇ GELMEDİ';
    if (bayat) {
      if (!u.aktif) { u.aktif = true; u.gun = gun; u.anonsBekliyor = true; olay = { ad: ad, duzeldi: false }; }
      else if (yas != null && gun > u.gun) { u.gun = gun; olay = { ad: ad, duzeldi: false }; }       // her gün bir satır daha
    } else if (u.aktif && yas != null && yas < YK.DUZELDI_SA) {
      u.aktif = false; u.anonsBekliyor = false; olay = { ad: 'YEDEK tekrar alınıyor', duzeldi: true };
    }
    var sa = YK.saat(simdi);
    if (u.aktif && u.anonsBekliyor && sa >= YK.ANONS_BAS && sa < YK.ANONS_SON) {
      u.anonsBekliyor = false;
      anons = yas != null ? 'Dikkat. Günlük yedek ' + gun + ' gündür alınamadı.' : 'Dikkat. Günlük yedek bildirimi hiç gelmedi. Bilgisayardaki yedek betiği güncel olmayabilir.';
    }
    d.uyari = u;
    return { durum: d, olay: olay, anons: anons };
  },
};
if (typeof module !== 'undefined') module.exports = YK;
