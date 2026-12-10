// Özel gün kutlaması — SAF mantık (Node-RED işlevine ve test.mjs'e aynı metin gömülür).
// Kullanıcının yazdığı günler (doğum günü, yıl dönümü, özel gün) her yıl aynı gün, belirlenen saatte (varsayılan 08:30) bir kez kutlanır:
// Nest hoparlörden anons (+ isteğe bağlı kısa ışık gösterisi, Node-RED işlevinde). Gece (22:00'den sonra) kutlama başlatılmaz.
// Türkiye kalıcı UTC+3 olduğundan saat hesabı sabit +3 saattir.
var OG = {
  TURLER: ['dogumgunu', 'yildonumu', 'ozel'], MAX: 20, SON_SAAT: 22, VARSAYILAN_SAAT: '08:30',
  _t: function (s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); },
  ist: function (ms) { var d = new Date(ms + 3 * 3600000); return { tarih: d.toISOString().slice(0, 10), yil: d.getUTCFullYear(), ay: d.getUTCMonth() + 1, gun: d.getUTCDate(), dk: d.getUTCHours() * 60 + d.getUTCMinutes() }; },
  dk: function (hhmm) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm)); if (!m) return NaN; var h = Number(m[1]), n = Number(m[2]); return h < 24 && n < 60 ? h * 60 + n : NaN; },
  artik: function (y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; },
  ayGun: function (ay, y) { return [31, OG.artik(y || 2024) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][ay - 1]; },
  adGecerli: function (a) { return typeof a === 'string' && /^[\p{L}\p{N}][\p{L}\p{N} .,'\-]{0,39}$/u.test(a.trim()); },
  // Liste doğrulama → {ok, liste} | {ok:false, hata}
  temizle: function (liste) {
    if (!Array.isArray(liste)) return { ok: false, hata: 'liste bekleniyor' };
    if (liste.length > OG.MAX) return { ok: false, hata: 'en çok ' + OG.MAX + ' özel gün' };
    var cikti = [], kul = {};
    for (var i = 0; i < liste.length; i++) {
      var o = liste[i] || {}, no = i + 1;
      if (!OG.adGecerli(o.ad)) return { ok: false, hata: no + '. gün: ad boş ya da geçersiz (harf/rakam, en çok 40)' };
      var tur = OG.TURLER.indexOf(o.tur) >= 0 ? o.tur : 'ozel';
      var ay = Number(o.ay), gun = Number(o.gun);
      if (!(ay >= 1 && ay <= 12) || ay !== Math.floor(ay)) return { ok: false, hata: no + '. gün: ay geçersiz' };
      if (!(gun >= 1 && gun <= OG.ayGun(ay, 2024)) || gun !== Math.floor(gun)) return { ok: false, hata: no + '. gün: gün geçersiz' };
      var yil = null; if (o.yil !== '' && o.yil != null) { yil = Number(o.yil); if (!(yil >= 1900 && yil <= 2100) || yil !== Math.floor(yil)) return { ok: false, hata: no + '. gün: yıl 1900–2100 olmalı' }; }
      var saat = OG.dk(o.saat || OG.VARSAYILAN_SAAT); if (isNaN(saat) || saat >= OG.SON_SAAT * 60) return { ok: false, hata: no + '. gün: saat geçersiz (en geç 21:59)' };
      var id = /^[a-z0-9]{1,12}$/i.test(String(o.id || '')) && !kul[o.id] ? String(o.id) : 'g' + no + Math.floor(Math.random() * 1e5); kul[id] = 1;
      cikti.push({ id: id, ad: o.ad.trim(), tur: tur, ay: ay, gun: gun, yil: yil, saat: (saat >= 600 ? '' : '0') + Math.floor(saat / 60) + ':' + (saat % 60 < 10 ? '0' : '') + (saat % 60), mesaj: OG._t(o.mesaj, 120), isik: o.isik === true });
    }
    return { ok: true, liste: cikti };
  },
  // Bugüne denk gelenler (29 Şubat olan, artık yıl olmayan yılda 28 Şubat'ta kutlanır)
  bugunku: function (liste, ist) {
    return (liste || []).filter(function (o) {
      if (o.ay === ist.ay && o.gun === ist.gun) return true;
      return o.ay === 2 && o.gun === 29 && ist.ay === 2 && ist.gun === 28 && !OG.artik(ist.yil);
    });
  },
  metin: function (o, ist) {
    var sel = ist.dk < 720 ? 'Günaydın!' : 'Merhaba!', n = o.yil ? ist.yil - o.yil : 0, ad = o.ad, t;
    if (o.mesaj) t = sel + ' ' + o.mesaj;
    else if (o.tur === 'dogumgunu') t = sel + ' Bugün ' + ad + ' için çok özel bir gün' + (n > 0 && n < 131 ? '. ' + ad + ' bugün ' + n + ' yaşına giriyor' : ': doğum günü') + '! Nice mutlu yıllara!';
    else if (o.tur === 'yildonumu') t = sel + ' Bugün ' + ad + '! ' + (n > 0 && n < 131 ? n + '. yıl kutlu olsun!' : 'Nice yıllara!');
    else t = sel + ' Bugün ' + ad + '! Kutlu olsun!';
    if (t.length > 180) { t = t.slice(0, 180); var i = Math.max(t.lastIndexOf(' '), t.lastIndexOf('.')); t = t.slice(0, i > 100 ? i : 180); }
    return t;
  },
  // g = {simdi, gunler, durum, aktif} → {durum, gonder:[{id, ad, metin, isik}]}
  karar: function (g) {
    var d = JSON.parse(JSON.stringify(g.durum || {})), ist = OG.ist(g.simdi), gonder = [];
    d.yapildi = d.yapildi || {};
    Object.keys(d.yapildi).forEach(function (k) { if (d.yapildi[k] !== ist.tarih) delete d.yapildi[k]; });     // eski günlerin kayıtları temizlenir
    if (g.aktif === false) return { durum: d, gonder: [] };
    OG.bugunku(g.gunler, ist).forEach(function (o) {
      var saat = OG.dk(o.saat || OG.VARSAYILAN_SAAT);
      if (d.yapildi[o.id] === ist.tarih || ist.dk < saat || ist.dk >= OG.SON_SAAT * 60) return;
      d.yapildi[o.id] = ist.tarih; gonder.push({ id: o.id, ad: o.ad, metin: OG.metin(o, ist), isik: o.isik === true });
    });
    return { durum: d, gonder: gonder };
  },
};
if (typeof module !== 'undefined') module.exports = OG;
