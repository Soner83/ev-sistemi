# SONER SMART TV — Son Test ve Teknik Rapor (Aşama 7)

Tarih: 2026-11-28 · TV: TCL Smart TV Pro (Oturma Odası), 192.168.1.132, Android TV 12
Uygulama: `com.karademir.smarttv` 1.0 (~62 KB) · Kaynak: `tv-stick\tcl\soner-smart-tv\` · Derleme: `derle.ps1`
Home yönlendirici: `com.karademir.evtusu` · Kaynak: `tv-stick\tcl\ev-tusu\`

---

## 1. Kabul kriterleri

| Kriter | Sonuç | Nasıl doğrulandı |
|---|---|---|
| TV açılınca SONER SMART TV otomatik açılır | ✅ | Yeniden başlatma: 41 sn'de önde. Google TV bir an görünebilir (root olmadan engellenemez). |
| Home tuşu ana ekranımıza döner | ✅ (ADB ile) | Ana ekrandan, YouTube'dan ve TV ayarlarından Home denendi. **Gerçek kumandayla denenmedi.** |
| Ana ekran hızlı ve akıcı | ✅ | Uygulamadan dönüş 0,17 sn. Gezinmede 156 karede 1 takılma, kare süresi %95'te 12 ms. |
| Uygulamalar sorunsuz açılır | ✅ | Play Store, YouTube, YouTube Music, TV, Televizo, TV'de Radyo, Ayarlar ve TCL Channel açıldı, Home ile dönüldü. |
| Kumandayla bütün menüler | ✅ | Ana ekran, Akıllı Ev, Kameralar, Senaryolar, Hızlı Ayarlar yön/OK/Geri/uzun OK ile kullanıldı. |
| Akıllı ev paneli cihazları kontrol eder | ✅ | Yemek Odası ışığı aç→kapat (iHost'ta doğrulandı). Onay penceresi ve kombi menüsü denendi. |
| Kamera merkezi görüntüleri açar | ✅ | Kapı, Üst Kat, Yatak Odası, Çocuk Odası (H.265 dahil) canlı, tam ekran. |
| iHost ve eWeLink korunur | ✅ | Tek sunucu değişikliği: Node-RED kamera aktarmasının izin listesi (onaylı, yedekli). |
| Yeniden başlatmada ayarlar kalır | ✅ | Son kullanılanlar ve sıralama yeniden başlatmadan sonra yerindeydi. |
| Eski arayüze dönüş | ✅ | `pm disable-user com.karademir.smarttv` → Home eski ekranı açtı; `pm enable` → yeni ekran geri. |

## 2. Kaynak tüketimi (ölçülen)

| Durum | Uygulama belleği (PSS) | TV boş bellek | İşlemci |
|---|---|---|---|
| Ana ekran (kamera hiç açılmadan) | 22–32 MB | ~650–900 MB | 60 sn'de %0,12 |
| Kamera izlerken | ~60 MB + tarayıcı işlemi | ~511 MB | ~%18 (4 çekirdek) |
| Kameradan çıktıktan sonra | ~75 MB (sabit) | ~650–710 MB | ~%0, ağ trafiği durur |
| 5 tur ekran aç/kapa | 74 → 75 MB | değişmedi | — |

Bellek sızıntısı görülmedi. Kamera ekranı bir kez açılınca tarayıcı kütüphanesi bellekte kalıyor (~40 MB), artmıyor.

**4K:** Panel 3840×2160 60 Hz'de çalışıyor. Arayüz, TV'nin kendi ayarıyla 1920×1080'de çizilip 4K'ya büyütülüyor. Performans için bu en iyi seçenek, yazılar keskin.

## 3. Yapılamayanlar / desteklenmeyenler

| Madde | Durum | Neden |
|---|---|---|
| Google TV'nin hiç görünmemesi | ❌ | Varsayılan ana ekran değiştirilemiyor. Google TV kapatılınca TCL kurtarma ekranı açılıyor. Root gerekir, yapılmadı. |
| Netflix/Prime/Disney+ içeriklerini tek ekranda toplama, izleme listesi, kategoriler, öneriler | ❌ | Bu servislerin açık API'si yok. "İzlemeye devam et" verisini yalnız Google TV okuyabiliyor. Taklit edilmedi. |
| Belirlenen saatte otomatik kapanma | ❌ (uygulamadan) | Sıradan uygulama TV'yi kapatamaz. TCL'nin kendi uyku zamanlayıcısı kullanılmalı. Hızlı Ayarlar'dan TV ayarları açılıyor. |
| Sonoff S-CAM görüntüsü | ❌ | iHost'ta çevrimdışı, go2rtc'de akışı yok. |
| Uygulama çökünce kendiliğinden yeniden açılma | ⚠ kısmen | Home tuşu ya da Google TV'nin öne gelmesi ekranı yeniden açar. Çökme testi yapılmadı. |

## 4. Eksik kalanlar (yapılabilir, bu sürümde yok)

- **Ekran koruyucu:** Mevcut ekran koruyucu (saat, hava, namaz) çalışıyor. İstenen koyu tema ve kişisel fotoğraf galerisi eklenmedi.
- **Netflix ve Prime Video:** TV'de kurulu ama kapalı. Ana ekranda görünmeleri için açılmaları gerekiyor. Bu senin onayını bekliyor.
- **Disney+, HBO Max, Spotify:** Kurulu değil. Google Play'den kurulursa ana ekrana kendiliğinden gelir.
- **Uygulama kartlarının görünümü:** Kartlarda uygulamaların kendi afişleri kullanılıyor. Bazı afişler açık renkli olduğu için koyu tasarımla tam uyuşmuyor.

## 5. Bilinen riskler ve notlar

- **Kamera oynatıcısı (hls.js) internetten yükleniyor.** İnternet yoksa kamera ekranında "Oynatıcı yüklenemedi" yazar. Kapı tabletindeki sayfa da aynı şekilde çalışıyor.
- **TCL güncellemesi** "otomatik başlatma" iznini (`APP_AUTO_START`) ya da erişilebilirlik servisini sıfırlayabilir. Belirti: TV açılınca Google TV kalır. Çözüm:
  `adb shell appops set com.karademir.smarttv APP_AUTO_START allow` ve `adb shell settings put secure accessibility_enabled 1`
- **YouTube Music** bu TV'de kendini YouTube uygulamasının içinde açıyor. Bu uygulamanın kendi davranışı.
- **TV'nin IP adresi** değişebilir (.105 → .132). Modemde rezervasyon yok, eklenmedi.
- **Test sırasında bir kaza oldu:** "Perde Kapat" senaryosu yanlışlıkla çalıştı, hemen "Perde Aç" ile geri alındı.
- **Kamera prizleri:** Üst Kat, Yatak Odası ve Çocuk Odası prizleri 17:10'da uygulama dışından açıldı. Açık bırakıldı.

## 6. Geri alma

- **Hızlı:** `adb shell pm disable-user --user 0 com.karademir.smarttv` → eski ana ekran döner.
- **Tam:** `tv-stick\tcl-arayuz-yedek-20261128\GERI-ALMA.txt` (eski 3 APK, ayar dökümü).
- **Kamera aktarması:** `ev-paneli\yedek\flow-kapikamera-4kamera-oncesi-20261128.json` dosyası `PUT /flow/f2fb92d63f9422f0` ile geri yüklenir.
