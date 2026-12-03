# NSPanel EU · Aşama 4 Raporu (2026-12-03) — Berry `tr()` UTF-8 düzeltmesi

**Yapılmayanlar:** NSPanel'e bağlanma/yükleme yok, firmware yok, iHost ve Node-RED'e dokunulmadı, ağ/IP/DHCP ayarı yok.
Değişiklik yalnız PC'deki dosyalarda; canlı sisteme uygulanmadı.

## 1. Sorun
Ekran projesi utf-8 (USART HMI'de iso-8859-9 yok). Eski `tr()` metni iso-8859-9'a çeviriyordu; utf-8 ekranda Türkçe harfler bozuk çıkardı.

## 2. Yapılan (yalnız `berry/soner_nspanel.be`, `tr()` + 2. satırdaki yorum)
- `tr()` artık metni **çevirmeden bayt bayt aynen** geçirir (çift kodlama imkânsız).
- Ekran yazı tiplerinde olan çok baytlı harfler geçer: **Ç Ö Ü ç ö ü** (C3 xx), **Ğ ğ İ ı** (C4 xx), **Ş ş** (C5 xx), **° ·** (C2 xx).
- Başka çok baytlı karakter (é, €, emoji, …) **tek "?"** olur; yarım/bozuk dizi de "?" olur ve çökmez. Çıktı her zaman geçerli UTF-8.
- Değişmeyenler: `gonder()` (hâlâ `tr()` çağırıp `FFFFFF` ekler), `yazi()`, `deger()`, ayrıştırıcı, `ekran_durum()`, avizeler, HEPSİNİ KAPAT, diğer tüm işlevler (diff yalnız `tr()` bloğu ve yorum).
- Yedek: `yedek\soner_nspanel.be.asama4-oncesi-20261203` (ve `test.mjs.…`). `yedek\` git dışında, yalnız bilgisayarda.

## 3. Test sonuçları
**132 geçti, 0 kaldı** (önce 109). Tam çıktı `test\son-test-ciktisi.txt`.

- Düzeltmeden önce eski test paketini çalıştırdım: 108 geçti, 1 kaldı ("Berry dosyasında aynı eşleme"). Beklenen: eski test iso-8859-9 sabitlerini arıyordu.
- Test 6 UTF-8'e göre yeniden yazıldı (6 testten 29 teste). Diğer bölümler (1–5, 3b, 3c, 7) **hiç değişmedi** ve hepsi geçti: cihaz eşleme, durum, komut planı, LED eşleşmeleri, HEPSİNİ KAPAT, sığma, sözdizimi (blok 50 = 50).
- Yeni testler: tüm metin bayt bayt aynı; ş ı ç Ş Ç İ ö ü ğ tek tek 2 bayt ve doğru; `İ`=C4 B0, `ı`=C4 B1; "Ã Ä Å Â" gibi çift kodlama kalıntısı yok; ASCII komutlar ve `s_led0.txt="Açık"` gibi karışık komutlar aynen; é → `?`, emoji → tek `?`, € → tek `?`; yarım dizi çökmez; boş metin; 4 yazı tipinin tüm karakterleri aynen geçer; Berry dosyasında eski iso-8859-9 kalıpları yok; izinli diziler JS kopyasıyla aynı.
- Ek: ekran simülatörü (Aşama 3) aynı UTF-8 baytlarını doğru gösterdi (Aralık, Şubat, Çarşamba, Açık…).

## 4. Sınırlar (dürüst not)
- Berry yorumlayıcısı bu bilgisayarda yok; `tr()` Berry kodu **çalıştırılmadı**. Doğrulama: aynı mantığın JS kopyası, Berry dosyasıyla ortak sabit denetimi ve blok sayımı. Gerçek çalıştırma panelde olacak.
- Test, canlı Ev Paneli listesini yalnız okur (GET); okunan `ornek-liste.json` geri alındı.

## 5. Değişen dosyalar
`berry/soner_nspanel.be` (tr() + yorum), `test/test.mjs` (bölüm 6), `test/son-test-ciktisi.txt`, `ASAMA4-RAPOR.md` (yeni), `CLAUDE.md` (günlük).

## 6. Sonraki adım (ayrı onay gerekir)
Node-RED NSPanel sekmesi ve panele yazma. Orijinal ekran yazılımına dönüş yolu hâlâ çözülmedi.
