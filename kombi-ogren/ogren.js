// Kombi öğrensin + ön ısıtma: SAF mantık (Node-RED işlevine ve test.mjs'e aynı metin gömülür).
// 1) ÖĞRENME (her zaman, hiçbir şey yazmaz): kombi sürekli açık kaldığı "koşu"larda odanın ısınma hızını (°C/saat) ölçer,
//    dış sıcaklık bandına göre saklar; hız = o banttaki son koşuların medyanı (yeterli veri yoksa genel, o da yoksa varsayılan).
// 2) ÖN ISITMA (yalnız mod "acik" iken yazar): kullanıcı programı "Hafta içi 18:30'da 22°, 23:00'e kadar" der; kombi, odanın o dereceye
//    tam saatinde ulaşması için gereken süre kadar ÖNCE Ev modunun derecesini program derecesine çıkarır, program bitince eski dereceyi
//    geri yazar. Yalnız "Ev" (home) modunun derecesine dokunur; elle değişiklik görülürse bırakır (geri yazmaz).
// Türkiye kalıcı UTC+3 olduğu için saat hesabı sabit +3 saattir.
var KO = {
  VARSAYILAN_HIZ: 1.2,            // °C/saat — öğrenme verisi yokken
  BANT: [ { ad: 'çok soğuk (<3°)', max: 3 }, { ad: 'serin (3–9°)', max: 9 }, { ad: 'ılık (≥9°)', max: Infinity } ],
  PAYI: 1.15, EK_DK: 10,          // hesaplanan süreye %15 pay + 10 dk
  EN_COK_DK: 180,                 // ön ısıtma en fazla bu kadar önce başlar
  KOSU_EN_AZ_DK: 20, KOSU_EN_AZ_DERECE: 0.4, ARA_EN_COK_DK: 12, HIZ_EN_COK: 6,
  YETERLI: 3,                     // bir bantta güvenilir sayılmak için gereken koşu sayısı
  SON_KOSU: 40,                   // hız hesabında son kaç koşu
  EN_AZ: 16, EN_COK: 25, MAX_PROGRAM: 6,
  GERI_YAZ_SA: 72,                // bitmiş ön ısıtmanın eski derecesi en geç bu kadar saat içinde Ev moduna dönünce yazılır
  _y: function (x) { return Math.round(x * 100) / 100; },
  // ---- zaman ----
  ist: function (ms) { var d = new Date(ms + 3 * 3600000); return { tarih: d.toISOString().slice(0, 10), gun: d.getUTCDay() || 7, dk: d.getUTCHours() * 60 + d.getUTCMinutes() }; },
  ms: function (tarih, dk) { return Date.parse(tarih + 'T00:00:00Z') - 3 * 3600000 + dk * 60000; },
  dk: function (hhmm) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm)); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; },
  hhmm: function (ms) { var i = KO.ist(ms), h = Math.floor(i.dk / 60), m = i.dk % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; },
  // ---- öğrenme ----
  bantNo: function (dis) { if (typeof dis !== 'number' || !isFinite(dis)) return -1; var i = 0; while (i < KO.BANT.length - 1 && dis >= KO.BANT[i].max) i++; return i; },
  _kapat: function (k) {
    var dur = (k.son - k.basla) / 60000, fark = k.odaSon - k.oda0;
    if (dur < KO.KOSU_EN_AZ_DK || fark < KO.KOSU_EN_AZ_DERECE) return null;
    var hiz = fark / (dur / 60);
    if (!(hiz > 0) || hiz > KO.HIZ_EN_COK) return null;
    return { t: k.basla, dk: Math.round(dur), fark: KO._y(fark), hiz: KO._y(hiz), dis: typeof k.dis0 === 'number' ? k.dis0 : null };
  },
  // Bir örnek işle: o = {zaman, oda, kombi (bool), dis}. Biten koşu varsa kosu olarak döner.
  ornekIsle: function (durum, o) {
    var d = JSON.parse(JSON.stringify(durum || {})), biten = null, k = d.kosu;
    var ok = typeof o.oda === 'number' && isFinite(o.oda);
    if (k && (!ok || !o.kombi || (o.zaman - k.son) / 60000 > KO.ARA_EN_COK_DK)) { biten = KO._kapat(k); d.kosu = null; }
    if (ok && o.kombi) {
      if (!d.kosu) d.kosu = { basla: o.zaman, oda0: o.oda, dis0: o.dis, son: o.zaman, odaSon: o.oda };
      else { d.kosu.son = o.zaman; d.kosu.odaSon = o.oda; }
    }
    return { durum: d, kosu: biten };
  },
  _medyan: function (a) { var s = a.slice().sort(function (x, y) { return x - y; }), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; },
  hiz: function (kosular, dis) {
    var son = (kosular || []).slice(-KO.SON_KOSU).filter(function (k) { return typeof k.hiz === 'number'; });
    var b = KO.bantNo(dis);
    if (b >= 0) {
      var s = son.filter(function (k) { return KO.bantNo(k.dis) === b; });
      if (s.length >= KO.YETERLI) return { hiz: KO._y(KO._medyan(s.map(function (k) { return k.hiz; }))), n: s.length, kaynak: 'öğrenilen · ' + KO.BANT[b].ad };
    }
    if (son.length >= KO.YETERLI) return { hiz: KO._y(KO._medyan(son.map(function (k) { return k.hiz; }))), n: son.length, kaynak: 'öğrenilen · genel' };
    return { hiz: KO.VARSAYILAN_HIZ, n: son.length, kaynak: 'varsayılan (henüz öğrenmedi)' };
  },
  bantlar: function (kosular) {
    var son = (kosular || []).slice(-KO.SON_KOSU).filter(function (k) { return typeof k.hiz === 'number'; });
    return KO.BANT.map(function (b, i) {
      var s = son.filter(function (k) { return KO.bantNo(k.dis) === i; });
      return { ad: b.ad, n: s.length, hiz: s.length ? KO._y(KO._medyan(s.map(function (k) { return k.hiz; }))) : null };
    });
  },
  // Odayı hedefe çıkarmak için gereken dakika (0 = gerek yok)
  sure: function (oda, hedef, hiz) {
    var fark = hedef - oda; if (!(fark > 0.1) || !(hiz > 0)) return 0;
    return Math.min(KO.EN_COK_DK, Math.round(fark / hiz * 60 * KO.PAYI + KO.EK_DK));
  },
  // ---- program doğrulama ----
  programTemizle: function (liste) {
    if (!Array.isArray(liste)) return { ok: false, hata: 'liste bekleniyor' };
    if (liste.length > KO.MAX_PROGRAM) return { ok: false, hata: 'en çok ' + KO.MAX_PROGRAM + ' program' };
    var cikti = [], kul = {};
    for (var i = 0; i < liste.length; i++) {
      var p = liste[i] || {}, no = i + 1;
      var gun = Array.isArray(p.gunler) ? p.gunler.map(Number).filter(function (x, j, a) { return x >= 1 && x <= 7 && x === Math.floor(x) && a.indexOf(x) === j; }).sort() : [];
      if (!gun.length) return { ok: false, hata: no + '. program: gün seçilmemiş' };
      var s = KO.dk(p.saat), b = KO.dk(p.bitis);
      if (!(s >= 0 && s < 1440) || !(b >= 0 && b < 1440)) return { ok: false, hata: no + '. program: saat geçersiz (SS:DD)' };
      if (!(b > s)) return { ok: false, hata: no + '. program: bitiş saati başlangıçtan sonra olmalı (gece yarısını geçmez)' };
      var der = Number(p.derece);
      if (!isFinite(der) || der < KO.EN_AZ || der > KO.EN_COK) return { ok: false, hata: no + '. program: derece ' + KO.EN_AZ + '–' + KO.EN_COK + ' arası olmalı' };
      var id = /^[a-z0-9]{1,12}$/i.test(String(p.id || '')) && !kul[p.id] ? String(p.id) : 'p' + no + Math.floor(Math.random() * 1e4);
      kul[id] = 1;
      var ad = String(p.ad == null ? '' : p.ad).replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 20);
      cikti.push({ id: id, ad: ad, gunler: gun, saat: KO._hh(s), bitis: KO._hh(b), derece: Math.round(der * 2) / 2, acik: p.acik !== false });
    }
    return { ok: true, liste: cikti };
  },
  _hh: function (dk) { var h = Math.floor(dk / 60), m = dk % 60; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; },
  // ---- karar ----
  // g = {simdi (ms), termo {kontrol, secenek, hedef, sicaklik}, programlar, durum, dis, kosular}
  karar: function (g) {
    var d = JSON.parse(JSON.stringify(g.durum || {})), t = g.termo || {}, simdi = g.simdi, mod = d.mod || 'kuru';
    d.yapildi = d.yapildi || {}; d.denendi = d.denendi || {};
    var bos = function (not) { return { durum: d, yaz: null, not: not }; };
    var termoVar = t && typeof t.hedef === 'number';
    var o = d.onisitma;
    // 1) süren (ya da bitmiş ama eski derecesi geri yazılmamış) ön ısıtma
    if (o) {
      if (!termoVar) return bos('termostat okunamadı');
      var home = t.secenek === 'home', bitir = simdi >= o.bitis || mod !== 'acik';
      if (!bitir) {
        if (home && Math.abs(t.hedef - o.yazilan) > 0.04) { d.onisitma = null; return bos('elle değişiklik görüldü (' + t.hedef + '°), ön ısıtma bırakıldı; eski dereceye dokunulmadı'); }
        return bos('ön ısıtma sürüyor: ' + o.yazilan + '° · ' + KO.hhmm(o.bitis) + "'e kadar");
      }
      if (simdi > o.bitis + KO.GERI_YAZ_SA * 3600000) { d.onisitma = null; return bos('ön ısıtma kaydı çok eski, bırakıldı'); }
      if (!home || !t.kontrol) return bos('ön ısıtma bitti; Ev moduna dönünce eski derece (' + o.onceki + '°) geri yazılacak');
      if (Math.abs(t.hedef - o.yazilan) > 0.04) { d.onisitma = null; return bos('derece elle değişmiş (' + t.hedef + '°), eski dereceye dokunulmadı'); }
      d.onisitma = null;
      return { durum: d, yaz: o.onceki, not: 'ön ısıtma bitti: ' + o.onceki + '° geri yazıldı' };
    }
    if (mod === 'kapali') return bos('kapalı');
    var progs = (g.programlar || []).filter(function (p) { return p && p.acik !== false; });
    if (!progs.length) return bos('program yok (öğrenme sürüyor)');
    if (!termoVar) return bos('termostat okunamadı');
    var ist = KO.ist(simdi), hz = KO.hiz(g.kosular, g.dis), kay = mod === 'acik' ? d.yapildi : d.denendi, siradaki = null;
    for (var i = 0; i < progs.length; i++) {
      var p = progs[i];
      if (p.gunler.indexOf(ist.gun) < 0) continue;
      var hedefMs = KO.ms(ist.tarih, KO.dk(p.saat)), bitisMs = KO.ms(ist.tarih, KO.dk(p.bitis));
      if (simdi >= bitisMs || kay[p.id] === ist.tarih) continue;
      var ad = '«' + (p.ad || p.saat) + '» ', oda = t.sicaklik;
      if (typeof oda !== 'number') { siradaki = siradaki || 'oda sıcaklığı okunamadı'; continue; }
      var gerek = KO.sure(oda, p.derece, hz.hiz), baslaMs = hedefMs - gerek * 60000;
      if (simdi < baslaMs) { siradaki = siradaki || ('bekliyor: ' + ad + p.saat + ' (' + p.derece + '°)'); continue; }
      if (oda >= p.derece - 0.2) { kay[p.id] = ist.tarih; return bos(ad + 'oda zaten ' + oda + '°, ön ısıtma gerekmedi'); }
      if (t.hedef >= p.derece - 0.04) { kay[p.id] = ist.tarih; return bos(ad + 'hedef zaten ' + t.hedef + '°, ön ısıtma gerekmedi'); }
      var ne = ad + p.saat + ' ' + p.derece + '°: oda ' + oda + '° → ' + gerek + ' dk önce (' + hz.hiz + ' °/sa, ' + hz.kaynak + ')';
      if (mod !== 'acik') { kay[p.id] = ist.tarih; return bos('DENEME — yapardı: ' + ne + '; hedef ' + t.hedef + '° → ' + p.derece + '°'); }
      if (!t.kontrol) return bos('köprüde kontrol kapalı');
      if (t.secenek !== 'home') return bos('Ev modunda değil (' + t.secenek + '), dokunulmadı: ' + ad.trim());
      kay[p.id] = ist.tarih;
      d.onisitma = { id: p.id, tarih: ist.tarih, onceki: t.hedef, yazilan: p.derece, basla: simdi, bitis: bitisMs };
      return { durum: d, yaz: p.derece, not: 'ÖN ISITMA BAŞLADI: ' + ne };
    }
    return bos(siradaki || 'bugün için başka program yok');
  },
};
if (typeof module !== 'undefined') module.exports = KO;
