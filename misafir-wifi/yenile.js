// Misafir ağ şifresini yenileme — SAF mantık (modem ve dosya erişimi dışarıdan verilir; test.mjs sahte modemle sınar).
// Güvenlik kuralları:
//  • Modem yazılmadan kartın şifresi ASLA değişmez (kart ile modem hep aynı kalır). Yazma hata verirse eski şifre geçerli kalır.
//  • Yalnız kayıtlı MİSAFİR ağının satırına yazılır (modem.json: oid + ağ adı alanı + şifre alanı). Ayar yoksa hiçbir şey yazılmaz.
//  • Modem verirse yazdıktan sonra geri okunur; uyuşmazsa eski şifre modeme geri yazılır.
//  • Yazmadan önce o satırın eski hali yedeklenir.
var KY = {
  ALFABE: 'abcdefghjkmnpqrstuvwxyz23456789',   // i, l, o, 0, 1 yok: yazarken karışmasın
  sifreUret: function (rastgeleBayt, uzunluk) {
    uzunluk = uzunluk || 10; var A = KY.ALFABE, sinir = 256 - (256 % A.length), out = '';
    while (out.length < uzunluk) { var b = rastgeleBayt(32); for (var i = 0; i < b.length && out.length < uzunluk; i++) if (b[i] < sinir) out += A[b[i] % A.length]; }
    return out;
  },
  // d = { modemIle(fn), oku(ad, varsayilan), yaz(ad, nesne), rastgeleBayt(n), simdi, kaynak ('otomatik'|'elle'), bekle(ms) }
  yenile: async function (d) {
    var wifi = d.oku('wifi.json', null), cfg = d.oku('modem.json', null);
    if (!wifi || !wifi.ssid || wifi.guvenlik === 'nopass') return { ok: false, hata: 'önce misafir ağı ayarlanmalı (şifreli ağ)' };
    if (!cfg || !cfg.oid || !cfg.adAlani || !cfg.sifreAlani) return { ok: false, hata: 'modem alanları henüz belirlenmedi (bir kez ayarlanır)' };
    var yeni = KY.sifreUret(d.rastgeleBayt, 10), son = null;
    for (var deneme = 1; deneme <= 3; deneme++) {
      try {
        await d.modemIle(async function (m) {
          var satirlar = await m.islem('gl', cfg.oid);
          var satir = (Array.isArray(satirlar) ? satirlar : []).filter(function (x) { return x && x[cfg.adAlani] === wifi.ssid; });
          if (satir.length !== 1) { var e = new Error(satir.length ? 'modemde aynı adlı birden fazla ağ var' : 'modemde "' + wifi.ssid + '" adlı ağ bulunamadı'); e.kesin = true; throw e; }
          var s = satir[0];
          d.yaz('yedek-modem-' + d.simdi + '.json', { zaman: d.simdi, oid: cfg.oid, satir: s });          // eski satır (eski şifre dahil) yalnız iHost'ta
          await m.islem('so', cfg.oid, (function () { var o = { stack: s.stack }; o[cfg.sifreAlani] = yeni; return o; })());
          var geri = (await m.islem('gl', cfg.oid) || []).filter(function (x) { return x && x[cfg.adAlani] === wifi.ssid; })[0];
          if (geri && typeof geri[cfg.sifreAlani] === 'string' && geri[cfg.sifreAlani] !== yeni) {         // modem şifreyi vermiyorsa bu kontrol atlanır
            try { var o2 = { stack: s.stack }; o2[cfg.sifreAlani] = wifi.sifre; await m.islem('so', cfg.oid, o2); } catch (x) {}
            var e2 = new Error('modem yeni şifreyi kabul etmedi, eskisine dönüldü'); e2.kesin = true; throw e2;
          }
        });
        son = null; break;
      } catch (e) { son = e; if (e.kesin || e.yanlis || deneme === 3) break; await d.bekle(20000); }
    }
    if (son) return { ok: false, hata: son.message };
    wifi.sifre = yeni; wifi.yenileme = { zaman: d.simdi, kaynak: d.kaynak || 'elle' }; d.yaz('wifi.json', wifi);
    return { ok: true };
  },
};
if (typeof module !== 'undefined') module.exports = KY;
