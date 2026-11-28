# SONER SMART TV — Aşama 1: Teknik Uygulanabilirlik Raporu

Tarih: 2026-11-28 · TV: TCL Smart TV Pro (Oturma Odası), IP 192.168.1.132
Bu aşamada **hiçbir değişiklik yapılmadı**; yalnız okuma komutları çalıştırıldı.
Mevcut arayüzün yedeği: `tv-stick\tcl-arayuz-yedek-20261128\` (geri alma: `GERI-ALMA.txt`).

---

## 1. TV'de doğrulanan bilgiler

| Konu | Sonuç |
|---|---|
| İşletim sistemi | **Android TV 12 (API 31)**, Google TV ana ekranı (`launcherx`). "TV+ OS / TVM6.2.2" TCL'nin Android üstündeki kendi katmanı (TV yayını, görüntü ayarları, `com.tcl.*` servisleri). Ayrı bir işletim sistemi değil. |
| Yapı | `user` / `release-keys`, doğrulanmış açılış **green** (kilitli), root yok. |
| İşlemci | Realtek RTD6748, 4 çekirdek (2× Cortex-A55 + 2× A75). Sistem **32 bit** (armeabi-v7a). |
| RAM | 1,8 GB görünür, boş kullanılabilir **~730 MB**. En çok yer kaplayan: Google servisleri 156 MB, Google TV ana ekranı 72 MB. |
| Depolama | /data 7,9 GB, 5,3 GB boş. |
| Ekran | Panel 3840×2160 60 Hz, HDR destekli. Arayüz katmanı **1920×1080'de çizilip 4K'ya büyütülüyor** (TV'nin kendi ayarı). Performans için bu en iyisi; yazılar 4K'da da keskin görünür. |
| WebView | Chrome 157 (güncel). |
| ADB | Ağ üzerinden açık (5555), Play Protect ADB kontrolü daha önce kapatılmıştı. |
| Bizim kurulu olanlar | Ana ekran (`com.karademir.anaekran`, ~21 MB RAM), Home yönlendirici (`com.karademir.evtusu`, erişilebilirlik servisi), ekran koruyucu (`com.karademir.ekran`). |

## 2. En önemli konu: açılışta ve Home tuşunda bizim ekran

- Varsayılan ana ekran **doğrudan değiştirilemiyor**: Google TV (öncelik 2) her zaman kazanıyor. Google TV kapatılınca TCL'nin "kurtarma" ekranı (öncelik 1) açılıp ekran siyah kalıyor — 25.11'de denendi, geri alındı. O ekranı kapatmaya Android izin vermiyor (SecurityException).
- **Şu an çalışan yöntem** (25.11'den beri): erişilebilirlik servisi (`EvTusu`) Google TV ana ekranı öne gelince bizim ekranı açıyor. Açılışta ve Home tuşunda bizim ekran geliyor, yeniden başlatma testi geçti.
- Sınır: Google TV bir an (~0,05 sn) görünüp geçebilir. Root olmadan bu tamamen sıfırlanamaz.
- **Öneri:** SONER SMART TV için aynı yöntemi kullanmak. Yeni uygulama ayrı paket olur (`com.karademir.smarttv`), `EvTusu` yalnızca yeni hedefe yönlendirilir. Eskiye dönmek tek ayar.

## 3. Özellik özellik uygulanabilirlik

### ✅ Yapılabilir (ek yazılım gerekmez)
- **Ana ekran**: logo, saat, tarih, internet durumu, sistem durumu (boş RAM/depolama), ayarlar düğmesi; koyu, sade, kumandayla tam kullanım; odaklanan öğe büyür ve parlar.
- **Uygulamalar**: TV'de kurulu ve açılabilen uygulamalar otomatik listelenir. Favoriler ve sıralama uygulama içinde saklanır.
- **Son kullanılanlar**: bizim ekrandan açılanlar uygulama içinde tutulur. Diğer yollarla açılanlar için "kullanım erişimi" izni ADB ile verilebilir (onayla).
- **Akıllı ev**: mevcut Ev Paneli API'si (`/panel/api/devices`, şifre/anahtar gerekmez) üzerinden **45 kayıt**: ışıklar, iki kanallı anahtarlar, LED'ler, prizler, perdeler (aç/kapat/durdur), lambader (parlaklık/renk), sıcaklık/nem, pencere ve hareket sensörleri, Kombi (hedef derece, aç/kapa), süpürgeler. Oda gruplaması 3D projedeki kayıtlı plandan (`/ssh/api/plan`) alınabilir. Sensörler salt okunur. Alarm ve kamera prizleri **çift onay** ister (mevcut kural).
- **Senaryolar**: Cast panosundaki 5 senaryo (Perde Aç/Kapat, Işık Kapat, Kamera Aç/Kapat) mevcut Node-RED adresinden çalıştırılabilir. Güvenlik modları (Ev/Dışarı/Uyku) de var; değiştirme onaylı olur.
- **Kapı kamerası**: mevcut `/kapi` HLS akışı TV'nin kendi oynatıcısıyla tam ekran açılabilir; ekrandan çıkınca akış kapanır (arka planda kaynak harcamaz).
- **Ekran koruyucu**: büyük saat, tarih, hava, namaz vakitleri zaten var; koyu temaya çevrilebilir. Fotoğraf galerisi (TV'ye ya da iHost'a konan fotoğraflar) eklenebilir.
- **Gece görünümü**: belirli saatlerde daha koyu ve kısık renkler.
- **Uygulama çökerse**: ana ekran çökünce Android ve EvTusu yeniden açar.

### ⚠ Onay ya da küçük ek iş gerektiren
- **Diğer 3 kamera** (Çocuk, Yatak, Üst Kat): go2rtc ev ağından şifre istiyor (401). Kapı kamerasındaki gibi Node-RED'e **salt okunur bir aktarma** eklenmesi gerekir. go2rtc ve kamera ayarlarına dokunulmaz, ama Node-RED'e ekleme yapılır → **onayınız gerekir**.
- **Sonoff S-CAM**: iHost'ta çevrimdışı görünüyor. Açılmadan görüntü alınamaz.
- **Netflix ve Amazon Prime Video**: TV'de kurulu ama **devre dışı** (sizden önce kapatılmış). Ana ekranda görünmesi için açılmaları gerekir → onayla, 1 komut, geri alınabilir.
- **Disney+, HBO Max, Spotify**: kurulu değil. Google Play'den sizin kurmanız gerekir (bu TV'de var mı Play'de görünür). Kurulunca ana ekrana kendiliğinden gelir.

### ❌ İşletim sistemi ya da servisler yüzünden yapılamayacaklar
- **Netflix/Prime/Disney+ içeriğini tek ekranda toplamak, izleme listesi, film-dizi kategorileri, öneriler**: bu servislerin herkese açık API'si yok; Android'in "izlemeye devam et" verisini sadece Google TV ana ekranı okuyabiliyor (sistem izni). Taklit edilmeyecek. Yapılabilen: uygulamaya tek tuşla gitmek, YouTube'da arama sayfasını doğrudan açmak.
- **Google TV'nin hiç görünmemesi** (%100): root olmadan mümkün değil. Bir an görünebilir.
- **Belirlenen saatte TV'yi kapatmak**: sıradan uygulama TV'yi kapatamaz. TCL'nin kendi **uyku zamanlayıcısı** kullanılabilir; ana ekrandan o ayara kısayol konur.
- **Ses tuşları**: TV'nin kendisi yönetir (değişmeden çalışır), bizim ayrı bir işimiz yok.
- **eWeLink bulutuna doğrudan bağlanma**: gerekmiyor ve önerilmez (hesap şifresi gerekir). eWeLink cihazları zaten iHost üzerinden geliyor.

## 4. Mimari önerisi (performans öncelikli)
- **Yerli Android uygulaması** (Java, hazır kütüphane yok). Şimdiki ana ekran gibi ~30–60 KB APK.
- Ana ekran web sayfası **olmayacak** (WebView ~80–120 MB RAM yer). Akıllı ev ekranları da yerli; veri JSON olarak Ev Paneli'nden gelir.
- Akıllı ev ve kamera ekranları **yalnızca açılınca** veri çeker; ana ekranda yoklama yok (sadece saat ve 15 dk'da bir hava).
- Kamera: Android'in kendi oynatıcısı (HLS). Ekrandan çıkınca durur.
- Hedef: ana ekran **< 40 MB RAM**, açılış **< 0,5 sn**, boşta işlemci ~%0.

## 5. Güvenlik riskleri ve önlemleri
| Risk | Önlem |
|---|---|
| Yönlendirme hatası yüzünden ana ekrana ulaşılamaması | Eski ana ekran ve Google TV yerinde kalır; ADB ile tek komutla geri alınır. Yedek alındı. |
| Kumandayla yanlışlıkla alarm/kamera prizi kapatma | Çift onay; sensörler ve Isıtma Modu salt okunur. |
| Şifre/anahtarların koda girmesi | Hiçbir şifre kullanılmıyor; Ev Paneli API'si ev ağında anahtar istemiyor. |
| TCL güncellemesinin izinleri sıfırlaması | Bilinen durum (appops). Güncellemeden sonra kontrol listesi. |
| Ev ağı dışından erişim | Uygulama yalnız 192.168.1.112'ye bağlanır. |

Fabrika ayarı, root, firmware, sistem uygulaması silme, iHost/go2rtc/kamera/modem ayarı **yok**.

## 6. Geliştirme sırası
1. **Aşama 2 – Tasarım**: koyu tema, logo, ana ekran + akıllı ev + kamera + ayarlar ekranlarının görsel örneği (PC'de resim). Onayınızı bekleriz.
2. **Aşama 3 – Ana ekran**: yeni APK, kumanda gezintisi, uygulamalar, durum çubuğu. Önce yönlendirme olmadan elle açılarak test.
3. **Aşama 4 – Akıllı ev**: oda oda cihazlar, aç/kapa, sensörler, Kombi, senaryolar.
4. **Aşama 5 – Kamera**: önce kapı kamerası; diğerleri için Node-RED aktarması (onaylı).
5. **Aşama 6 – Otomatik açılış**: EvTusu'nu yeni ekrana çevirme, yeniden başlatma testi.
6. **Aşama 7 – Son test**: RAM/işlemci ölçümü, kumanda, geri dönüş testi.

## 7. Tahmini kaynak ihtiyacı
- TV'de: ~100 KB depolama, ~30–40 MB RAM (şimdiki ana ekranla aynı seviye; eskisi kaldırılmadan durursa çalışmadığı için RAM yemez).
- iHost: ek yük yok (kamera aktarması yalnız izlerken çalışır).
- PC: mevcut derleme araçları (`C:\Users\soner\android-build`), indirme gerekmez.
- Her aşama birkaç oturum sürer; her biri sonunda TV'de denenir.

## 8. Sizden beklenen kararlar
1. Aşama 2'ye (tasarım örneği) geçelim mi?
2. Netflix ve Prime Video yeniden açılsın mı?
3. Diğer 3 kamera için Node-RED'e salt okunur aktarma eklensin mi? (Aşama 5'te)
4. Disney+, HBO Max, Spotify'ı Play Store'dan siz kuracak mısınız?
