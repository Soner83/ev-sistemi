# NSPanel EU · Aşama 3 Raporu (2026-12-03)

**Yapılmayanlar:** NSPanel'e bağlanma/dosya yükleme yok, firmware yok, iHost ayarı yok, Node-RED'e dokunulmadı.
Ekran testleri yalnız USART HMI'nin **sanal simülatöründe** yapıldı (cihaz bağlantısı yok).

## 1. Sonuç

| Madde | Sonuç |
|---|---|
| USART HMI 1.68.3 kurulumu | Kullanıcı kurdu (imzasız kurulum dosyası, Defender temiz) |
| Proje | `tjc\soner_nspanel.HMI` — cihaz **TJC4832T135_011**, yatay, 4 sayfa |
| Derleme | **Başarılı: 0 hata, 0 uyarı**, dosya 997.380 bayt |
| `.tft` | `tjc\derleme\soner_nspanel.tft` (SHA-256 `9355E74D…12FF`) |
| Ekran boyutu | `.tft` başlığında **480 × 320** (doğrulandı) |
| Bileşenler | **56 / 56** (ana 20, perde 16, led 17, gece 3), hepsinin adı `.HMI` içinde bulundu |
| Dokunma tuşları | **23 / 23** `D:` anahtarı `.HMI` içinde bulundu (`arayuz.json` ile birebir) |
| Sayfa açılış mesajları | Simülatör: `P:ana`, `P:perde`, `P:led`, `P:gece` döndü |
| Testler | 109/109 geçti (`node test\test.mjs`, değişiklik yok) |

Bellek (RAM 3584 B): ana 384, perde 376, led 312, gece 124 bayt. Resimler 510.552 B, yazı tipleri 12.652 B.

## 2. Yapılanlar

- Cihaz/yön ayarı: TJC4832T135_011, yön 90° (yatay), kodlama **utf-8** (bkz. 4. madde).
- 7 resim sırayla yüklendi (ID 0–6: ana_kapali, ana_acik, perde_normal, perde_basili, led_kapali, led_acik, gece).
- 4 yazı tipi (Segoe UI Semibold): f16, f24 (ASCII + Ç Ğ İ Ö Ş Ü ç ğ ı ö ş ü ° ·), r40, r72 (rakamlar).
- `program.s` yazıldı.
- 4 sayfa: `ana`, `perde`, `led`, `gece` (arka plan resimleri 0, 2, 4, 6). Sayfa giriş (`P:…`) ve dokunma (`sys0=0`) kodları girildi.
- Tüm bileşenler `BILESEN-LISTESI.md` değerleriyle: konum, boyut, yazı tipi, renk, `picc`/`picc2`, başlangıç yazısı.
- Dokunma bırakma kodları (`D:avize1` … `D:ledhepsi_kapat`), `page perde` / `page led` / `page ana`, zamanlayıcı (`tm0`, 1000 ms, 60 sn → `page gece`).
- Kutuların yazıların **arkasında** kalması için q bileşenleri "en alta" gönderildi (yoksa durum yazısını örterdi).

## 3. Doğrulama

- **Derleme:** 0 hata, 0 uyarı. `.tft` başlığı 480×320.
- **Simülatör, 4 sayfa** (`derleme\simulator\1…4`): konumlar tasarımla uyumlu, Türkçe harfler doğru (Aralık, Salı, Kapalı, açık, İKİSİ BİRDEN, ÇOCUK ODASI LED, KAPI ÜSTÜ).
- **Çalışma anı komutları** (Berry'nin göndereceği türden, simülatörde): `q_av1.picc=1` + `s_av1.txt="Açık"` → mor "açık" kutu; `t_sic.txt="22,5°"`, `t_nem`, `t_saat`, `t_tarih="12 Şubat Çarşamba"` (Ş, Ç) doğru; `j_p1.val=25`, `j_p2.val=100` çubuğu doğru; LED sayfasında `picc=5` → mavi "açık" kutu (`5…7` numaralı görüntüler).
- **Önizleme karşılaştırması:** gözle (piksel farkı alınmadı). Düzen `onizleme.html` ve `tasarim\ana-ekran.svg` ile aynı.
- **Yapılamayan:** simülatörde fare ile dokunma denendi ama tepki vermedi; bu yüzden `D:` kodları simülatörde **çalıştırılmadı**, yalnız editörde ve `.HMI` içinde doğrulandı. Gerçek dokunma testi panelde olacak.

## 4. Dikkat: iki sapma / karar bekleyen konu

1. **Kodlama utf-8, iso-8859-9 değil.** Bu USART HMI sürümünde iso-8859-9 seçeneği yok (yalnız ascii, gb2312, big5, shift-jis, utf-8, gbk). Yazı tipleri ve proje utf-8; Türkçe harfler simülatörde doğru çıktı.
   **Sonuç:** `berry\soner_nspanel.be` içindeki `tr()` metni iso-8859-9'a çeviriyor. utf-8 ekranda bu **yanlış** olur. Berry'de metni çevirmeden (olduğu gibi) göndermek gerekir. Bu dosyayı **değiştirmedim**; sonraki aşamada onayınızla düzeltilecek. (Test 6 de buna göre güncellenmeli.)
2. **`program.s`:** `int sys0=0,sys1=0,sys2=0` satırı eklendi (`sys0` kalan süre sayacı için tanımlı olmalı), sonra `bkcmd=0`, `baud=115200`, `dim=100`, `sys0=0`, `page 0`. Varsayılan "açılış bilgisi" satırı (`printh 00 00 00 ff ff ff 88 ff ff ff`) ve `recmod=0` çıkarıldı.
3. Küçük: ana sayfadaki `t_tarih` için `txt_maxl` 40 (tabloda 24). Zararsız.

## 5. Oluşan / değişen dosyalar

| Dosya | Durum |
|---|---|
| `tjc\soner_nspanel.HMI` | yeni (proje kaynağı, 8,4 MB) |
| `tjc\derleme\soner_nspanel.tft` | yeni (derlenmiş ekran dosyası) |
| `tjc\derleme\simulator\1…7-*.jpg` | yeni (simülatör görüntüleri) |
| `tjc\f16.zi`, `f24.zi`, `r40.zi`, `r72.zi` | yeni (yazı tipi dosyaları) |
| `ASAMA3-RAPOR.md` | yeni (bu rapor) |
| `README.md` | güncellendi |

Değişmeyenler: `arayuz-yap.mjs`, `tjc\arayuz.json`, resimler, `berry\`, `node-red\`, `test\` (yalnız çalıştırıldı; testin canlı listeyi okuyup yazdığı `ornek-liste.json` geri alındı).
Bilgisayarda: USART HMI `C:\Program Files (x86)\USART HMI`; çalışma klasörü `%APPDATA%\USART HMI\work`.

## 6. Sonraki adım (onayınızı bekliyor)
Ayrı ayrı onay gerektirir: (a) Berry `tr()` düzeltmesi, (b) Node-RED NSPanel sekmesi, (c) panele yazma (Tasmota/ekran dosyası) — orijinal ekran yazılımına dönüş yolu hâlâ çözülmedi, bu yüzden panelle ilgili hiçbir şey yapılmadı.
