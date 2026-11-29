# Gece bakım raporu — 30 Kasım 2026 (01:25–01:45)

## 1. Tablet (Huawei, iHost Cast panosu)
- **Kaldırılan 12 gereksiz Huawei uygulaması** (yalnız bu kullanıcı için; geri getirilebilir):
  Huawei Video, Huawei Müzik, Huawei Tarayıcı (+2 ek parçası), Dergi kilit ekranı, Oyun Asistanı,
  HiBoard (Intelligent), Petal Arama, Hava durumu, Hızlı Uygulamalar, Destek (Phoneservice).
  4 tanesi sistem izin vermediği için kalmadı (HiCard, Arıza onarım, Öneri servisi, HiAction).
- Dokunulmayanlar: eWeLink, eWeLink CAST, Mi Home, Smart Life, Reolink, Google Home, Chrome, Gbox (Google servisleri), bizim iki uygulama.
- Geri getirme: `adb shell cmd package install-existing <paket>`. Paket listesi yedeği: `tv-stick\tablet-yedek-20261130\paketler.txt`.

## 2. eWeLink CAST güncellemesi — YAPILMADI
- Tablette 2.1.2 var. Huawei AppGallery'de 2.1.4 görünüyor ama **imza farklı** (Çin sürümü "易微联CAST").
  Güncellemek için mevcut uygulamayı silmek gerekiyor → iHost pano eşleşmesi ve ayarlar gider. Bu yüzden iptal edildi.
- Google Play'de daha yeni bir resmî sürüm doğrulanamadı. Mevcut uygulamanın yedeği alındı: `tv-stick\tablet-yedek-20261130\*.apk`.
- Pano normal çalışıyor (ekran görüntüsüyle doğrulandı).

## 3. Tablet hızlandırma
- Animasyonlar 1,0x → 0,5x.
- eWeLink CAST ve ekran koruyucu "hızlı" modda derlendi.
- Uygulama önbellekleri temizlendi. Boş RAM ~2,28 GB → ~2,46 GB.
- Ekran kapanma süresi eskisi gibi 30 sn bırakıldı.
- Öneri (yapılmadı): **Gbox** arka planda ~700 MB RAM kullanıyor. Google Home/Chrome tablette gerekmiyorsa kaldırılabilir — sizin kararınız.

## 4. Tablet uygulama güncellemeleri — YAPILMADI
- Mağaza güncellemeleri ekrandan tek tek onay istiyor ve imza sorunu riski var (CAST'taki gibi). Gece, siz yokken yapılmadı.

## 5. Ev sistemi kontrolü
- 16 sayfa/API tek tek denendi: **hepsi çalışıyor** (Ev Paneli, 3D, TV ekranı, kapı kamerası, Cast kartları, süpürge, anons, müzik, TV aç, tablet interneti, Android uygulama indirme).
- 45 cihaz: yalnız **SONOFF KAMERASI çevrimdışı** (zaten biliniyordu).
- **Çocuk Odası Led** arada çevrimdışı görünüyor: Zigbee sinyali çok zayıf (-87 dBm). Çözüm: yakına bir Zigbee priz/röle (sinyal tekrarlayıcı) koymak.
- Pencere sensörleri pili artık %100 (değiştirilmiş).
- Süpürgeler: ikisi de şarjda, dolu, hata yok. Kombi 22°, bekliyor.
- iHost: yazılım 2.15.0, 12 gündür açık, işlemci ~%50 boşta, **RAM dar (~200 MB boş, takas yok)**. Şu an sorun yok; yeni eklenti kurmamak iyi olur.
- Node-RED 4.1.11, 11 sekme, hata yok.
- Hiçbir ayar değiştirilmedi (bozuk bir şey bulunmadı). Tanı için 1 geçici akış açıldı ve hemen silindi.

## 6. PC
- winget: bekleyen güncelleme yok.
- Temp, Windows Temp, Chrome/Edge önbelleği, çöp kutusu temizlendi (~55 MB; dün zaten temizlenmişti). C: boş 40,7 GB.
- Başlangıç programlarının hepsi zaten kapalı (OneDrive, Edge, Chrome, Acrobat, eWeLink kısayol).
- Yavaşlığın asıl nedeni değişmedi: 3,7 GB RAM + Celeron işlemci.

## 7. Sonra
- Rapor GitHub'a (ev-sistemi deposu) kaydedildi, e-postayla gönderildi, PC kapatıldı.
