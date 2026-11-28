# Akıllı Ev ve Ağ Analiz Raporu — Salt Okuma (1. ve 2. Aşama)

**Tarih:** 21 Kasım 2026 · **İnceleme yapılan bilgisayar:** EVPC / "Leptop" (192.168.1.145, 5 GHz Wi-Fi)
**Yöntem:**
- 1. aşama: Ağ taraması (ping, ARP, port kontrolü), şifre gerektirmeyen API'ler, SSDP keşfi, MQTT anonim bağlantı testi.
- 2. aşama: Sizin giriş yaptığınız Homebridge, iHost (eWeLink CUBE) ve modem arayüzleri yalnızca okundu.

**Hiçbir ayar değiştirilmedi, hiçbir kaydet / sil / yeniden başlat düğmesine basılmadı.** Şifreler ve tokenlar rapora yazılmadı.

---

## A. Mevcut Sistem Envanteri

### Altyapı
| Cihaz | IP | Sürüm | Durum |
|---|---|---|---|
| Modem TP-Link EX520v (Türk Telekom FiberHGW) | 192.168.1.1 | Yazılım EX520v_260514 | 3 gün 21 saattir açık. CPU %20, RAM %40. PPPoE, WAN 1 Gbps |
| Huawei Router (erişim noktası olarak) | 192.168.1.113 | — | Kablolu, 1 Gbps. Wi-Fi cihazlarının çoğu muhtemelen buna bağlı |
| Sonoff iHost (eWeLink CUBE) | 192.168.1.112 (kablolu, **100 Mbps**) | **2.15.0** | 17.11.2026 20:09'dan beri açık. CPU %18–32, **RAM %69**, 44°C |
| └ Docker: go2rtc | :1984 / :8554 / :8555 | **1.9.15** | Çalışıyor, 4 akış |
| └ Docker: Homebridge | :8581 | Homebridge **2.5.0**, UI **5.30.1**, Node.js v22.23.3 | Çalışıyor, HomeKit'e eşli. Docker imajı ve Node için güncelleme var |
| └ Docker: eWeLink Smart Home, Tile2CUBE-Weather | — | — | Çalışıyor |
| └ Dahili MQTT Broker | :1883 | — | Açık. Anonim bağlantı **reddediliyor** ✔ |
| Mi Kontrol Merkezi (Xiaomi hub) | 192.168.1.130 | — | Çevrimiçi |

Docker konteynerleri toplamda RAM'in %14,1'ini ve CPU'nun %9,3'ünü kullanıyor. SD kartta 56,4 GB'ın **2,24 GB**'ı dolu.

### Homebridge eklentileri
| Eklenti | Sürüm | Not |
|---|---|---|
| @mp-consulting/homebridge-ewelink | 1.2.5 | — |
| homebridge-cosa | 0.3.0 | — |
| homebridge-smartlife-cloud | 0.2.7 | "Annem priz" bulutta çevrimdışı |
| **Kamera eklentisi** | **YOK** | go2rtc kameraları HomeKit'e bağlı değil |

UI "Eklentiler: Güncel" gösteriyor. Child Bridge yapısı arayüzde görülemedi.

### Kameralar
| Kamera (modem adı / go2rtc adı) | IP | Model | Codec / bağlantı | Sabit IP | Wi-Fi |
|---|---|---|---|---|---|
| Dış Kamera / `kapi` | .127 | mijia.camera.v3 | H.264 / UDP | ✔ | Huawei AP üzerinden |
| Çocuk Oda Kamerası / `cocuk_odasi` | .138 | mijia.camera.v3 | H.264 / UDP | ✔ | Huawei AP üzerinden |
| Üst Kat Kamerası / `ust_kat` | .126 | chuangmi ipc019 | **H.265** / TCP | ✔ | Modem 2.4 GHz, RSSI 63, **6 dk önce yeniden bağlandı** |
| Yatak Oda Kamerası / `yatak_odasi` | .140 | chuangmi ipc019 | **H.265** / TCP | ✔ | Modem 2.4 GHz, **RSSI 37 (zayıf)**, **6 dk önce yeniden bağlandı** |
| SONOFF KAMERASI (S-CAM) | (.141 olabilir) | — | — | — | iHost'ta **çevrimdışı** |
| Reolink | **bulunamadı** | — | — | (.135 olabilir) | Ağda yok |

Her kameranın beslemesi akıllı fişe bağlı (.105, .106, .108, .110). iHost'ta hepsi "On" durumda.

### Sabit IP (DHCP rezervasyonu) — modemde 6 kayıt, **dokunulmadı**
.112 iHost · .126 Üst Kat · .127 Dış Kamera · .138 Çocuk Odası · .140 Yatak Odası · **.135 (MAC 94:A4:08:…)**

.135 kaydına ait cihaz şu an ağda yok. Bu Reolink kamera olabilir. Diğer 5 kayıt çalışıyor (kira süresi "Kalıcı").

DHCP havuzu .100–.200, kira süresi yaklaşık 1 saat. Modemde 37 istemci kayıtlı.

### iHost üzerindeki cihazlar ve senaryolar
- **28 cihaz.** Çevrimdışı olanlar: **Cosa Isıtma Modu, Cosa Kombi Çalışıyor, Cosa Oda Sıcaklığı ve Nem, SONOFF KAMERASI**.
- **5 manuel senaryo:** Perdeleri Aç/Kapat, Tüm Kameraları Aç/Kapat, Tüm Işıkları Kapat.
- **5 akıllı senaryo, hepsi etkin:** Sabah Perdeler, Lambaderi Aç, Uyku Modu, Uyku Modu İptal, Akşam Perdeleri Kapat.
- Senaryo kayıtlarında son 2 güne ait 10 çalıştırmanın **hepsi başarılı**.
- Zigbee haritası en son **23.09.2026**'da yenilenmiş. Harita grafik olarak çizildiği için metin olarak okunamadı; yenileme de tetiklenmedi.

---

## B. Performans Durumu

| Alan | Değer | Değerlendirme |
|---|---|---|
| iHost CPU | %18–32 (Homebridge'de %22) | Normal |
| iHost RAM | **%69**: 1,71 GB'ın 0,52 GB'ı boş | Sınırda. Yeni eklenti veya ffmpeg dönüştürme için az yer var |
| iHost sıcaklık | 44°C | İyi |
| iHost depolama | 2,24 / 56,43 GB (SD kart) | Çok iyi |
| iHost Ethernet | 100 Mbps (LAN3) | 4 düşük çözünürlüklü akış için yeterli; muhtemelen cihazın donanım sınırı |
| Modem | CPU %20, RAM %40 | Normal |
| Kablolu omurga | Modem ↔ iHost 2–6 ms, kayıp yok | Çok iyi |
| 2.4 GHz | Kanal 10 (otomatik), 20 MHz, b/g/n/ax | Uygun |
| 5 GHz | Kanal 128 **(DFS)** | Radar algılanırsa kanal değişir ve 5 GHz cihazlar kısa süre kopar |

---

## C. Tespit Edilen Sorunlar

| # | Sorun | Öncelik |
|---|---|---|
| 1 | **go2rtc şifresiz.** Ağdaki herkes kameraları izleyebilir ve ayarları değiştirebilir. `/api/config` Xiaomi bulut token'ını açık metin olarak döndürüyor. | **Kritik** |
| 2 | **Yatak odası ve üst kat kameraları Wi-Fi'dan kopup yeniden bağlanıyor** (ikisi de 6 dakikalık bağlantı). Yatak odası sinyali zayıf (RSSI 37). Görüntü kopmalarının doğrudan sebebi. | **Yüksek** |
| 3 | **Cosa termostatın 3 öğesi iHost'ta çevrimdışı.** "Kombi" cihazı (.125) ağda çevrimiçi, yani sorun ağda değil, entegrasyonda veya bulut bağlantısında. | **Yüksek** |
| 4 | **H.265 kameralar (ust_kat, yatak_odasi).** Tarayıcıda MSE ile oynatma sıkça başarısız olur ve HomeKit desteklemez. | **Yüksek** |
| 5 | **Kameralar HomeKit'e bağlı değil.** Homebridge'de kamera eklentisi yok, go2rtc ile Homebridge arasında bağlantı kurulmamış. Bilinçli bir tercih değilse eksik entegrasyon. | Orta |
| 6 | **UDP ile bağlanan kameralar (kapi, cocuk_odasi).** Paket kaybında bozuk kare ve donma olur. | Orta |
| 7 | **SONOFF KAMERASI (S-CAM) iHost'ta çevrimdışı.** .141 adresindeki "Unknown" Sonoff cihazı o olabilir; ağda görünüyor. | Orta |
| 8 | **Reolink bulunamadı.** .135 rezervasyonu var ama cihaz ağda yok. Kapalı, bağlantısız ya da artık kullanılmıyor olabilir. | Orta |
| 9 | **iHost RAM %69.** 4 kameranın 7/24 açık tutulması (`preload`) ve `debug` log seviyesi gereksiz yük oluşturuyor. | Orta |
| 10 | **Zigbee haritası 2 aydır yenilenmemiş.** Zigbee bağlantı kalitesi (LQI) bilinmiyor. | Orta |
| 11 | Homebridge Docker imajı ve Node.js için güncelleme mevcut. | Düşük |
| 12 | Modemde LAN'a açık SSH, SMB, MiniDLNA ve UPnP var. WAN adresi CGNAT (10.62.x) olduğu için internetten doğrudan erişim yok, risk düşük. | Düşük |
| 13 | 5 GHz DFS kanalı (128): radar algılanırsa kısa kopmalar olur. Akıllı cihazlar 2.4 GHz kullandığı için etkisi az. | Düşük |
| 14 | "Annem priz" SmartLife bulutunda çevrimdışı. | Düşük |
| 15 | Bugün 09:50'de Homebridge'de 1 başarısız giriş denemesi var. Büyük ihtimalle sizin giriş denemeniz; değilse dikkat edilmeli. | Bilgi |

---

## D. İyileştirme Önerileri

**Güvenlik (öncelikli)**
1. go2rtc'ye `api:` için kullanıcı adı ve şifre ekleyin. Kamera eklentisi eklenirse `rtsp:` için de ekleyin. → Sorun 1
2. Mi Home hesap şifresini değiştirip go2rtc'deki Xiaomi token'ını yenileyin. → Sorun 1

**Bağlantı kararlılığı**
3. Yatak odası ve üst kat kameraları için daha güçlü sinyal sağlayın: Huawei AP'yi veya bir mesh noktasını kameralara yaklaştırın ya da kameraları güçlü sinyale yakın konumlandırın. → Sorun 2
4. Cosa: Homebridge'deki Cosa eklentisinin ve eWeLink/Cosa bulut oturumunun geçerli olup olmadığını kontrol edin (yeniden giriş gerekebilir). → Sorun 3
5. S-CAM'in .141 olup olmadığını doğrulayın ve iHost'a yeniden eşleyin. → Sorun 7
6. Zigbee haritasını bir kez yenileyin (salt okumadır, ancak Zigbee ağında kısa süreli tarama trafiği oluşturur). → Sorun 10

**Performans**
7. go2rtc log seviyesini `info` yapın ve `preload`'ı yalnızca kapı kamerasında bırakın. → Sorun 9
8. H.265 kameralar için Mi Home'da H.264 seçeneği varsa onu kullanın. ffmpeg ile dönüştürme iHost'un RAM'i %69'dayken önerilmez. → Sorun 4
9. HomeKit'te kamera isteniyorsa `homebridge-camera-ffmpeg` eklentisini go2rtc'nin RTSP çıkışına (yalnızca H.264 kameralar) bağlayın. → Sorun 5

**Düşük öncelik**
10. Homebridge Docker ve Node güncellemesini, yedek aldıktan sonra yapın. → Sorun 11
11. Modemde kullanılmayan MiniDLNA, SMB ve UPnP'yi kapatın. → Sorun 12

---

## E. Riskler ve İşlem Öncesi Yedekler

| İşlem | Risk | Önce alınacak yedek |
|---|---|---|
| go2rtc'ye şifre eklemek | Şifresiz adresle bağlanan bir istemci görüntüyü kaybeder | `go2rtc.yaml` kopyası |
| Xiaomi token yenilemek | Yeni token girilene kadar 4 kameranın görüntüsü gelmez | `go2rtc.yaml` kopyası |
| `preload` kaldırmak / log seviyesi düşürmek | İlk açılışta 1–3 sn gecikme; sorun gidermede daha az detay | `go2rtc.yaml` kopyası |
| Kamera eklentisi eklemek | iHost RAM'i daha da yükselir | Homebridge tam yedeği |
| Homebridge / Node güncellemesi | Eklenti uyumsuzluğu, HomeKit eşleşmesinin bozulma riski | Homebridge tam yedeği (Ayarlar → Yedekle) |
| Cosa yeniden girişi | Termostat otomasyonları kısa süre çalışmaz | Cosa eklenti ayarlarının ekran görüntüsü |
| S-CAM yeniden eşleme | Kameraya bağlı senaryolar etkilenebilir | iHost yedeği |
| Zigbee haritasını yenilemek | Çok düşük risk; kısa süreli Zigbee trafiği | iHost yedeği + "Export Zigbee Device Data" |
| Modem servislerini kapatmak | DLNA/UPnP kullanan bir cihaz etkilenebilir | Modem yapılandırma yedeği; rezervasyon listesi bu raporda kayıtlı |

**Herhangi bir değişiklikten önce alınacak yedekler:**
1. iHost → Settings → Backup & Restore → **Create Backups** ve **Export Zigbee Device Data**
2. Homebridge → Ayarlar → Yedekle/Geri Yükle → tam yedek
3. `/config/go2rtc.yaml` kopyası
4. Modem → Sistem Araçları → yapılandırma yedeği
5. eWeLink uygulamasındaki sahnelerin ekran görüntüleri

**IP koruma kuralı:** Modemdeki 6 sabit IP kaydı (.112, .126, .127, .135, .138, .140) hiçbir işlemde değiştirilmeyecek.

---

## Ek: Cosa İncelemesi ve Homebridge Logu (17–21 Kasım)

Kaynak: Homebridge logu, 1.358 satır, 17.11 23:16 – 21.11 06:50 UTC.

- **Homebridge Cosa eklentisi (homebridge-cosa 0.3.0) çalışıyor.** 18.11 20:44 UTC'deki son yeniden başlatmada "🏠 Evim" termostatı hatasız oluşturuldu. O tarihten sonra hiç Cosa hatası yok. Sadece 18.11 gece 03:00–04:00 UTC arasında 3 kez "eklenti yavaş yanıt veriyor" uyarısı var (Cosa bulutunun gece yavaşlaması). Not: Homebridge "Aksesuarlar" sayfasında termostat listelenmedi; HomeKit'te görünüp görünmediğini siz kontrol edin.
- **iHost'taki Cosa öğeleri 21.11 00:03 UTC (03:03 TR saati) itibarıyla çevrimdışı.** Homebridge logunda o saatlerde hiçbir satır yok. Yani iHost'taki Cosa öğeleri Homebridge'den beslenmiyor; başka bir kaynaktan geliyor. Bu kaynak (eWeLink bulutu, bir otomasyon, betik vb.) henüz bulunamadı.
- **eWeLink eklentisi hiç çalışmıyor:** "eWeLink credentials not configured". Kurulu ama boşta duruyor. → Düşük
- **SmartLife:** 90'dan fazla zaman aşımı hatası ("m.life.home.space.list"). 5 saniyelik sorgu aralığı bulut tarafında sınırlamaya yol açıyor olabilir. → Orta
- **Camera-ffmpeg (artık kaldırılmış):** 18.11'e kadar "Üst Kat Xiaomi" için 600'den fazla H.265 çözme hatası var ("Could not find ref with POC", "Error constructing the frame RPS"). Bu, H.265'in HomeKit/ffmpeg zincirinde sorun çıkardığını doğruluyor. Homebridge'de bu kameraya ait önbellekte kalmış bir aksesuar hâlâ görünüyor. → Orta

### Cosa — Kök Neden (bulundu)
- iHost'taki 3 Cosa öğesi, bu bilgisayardaki `Desktop\cosa-ihost-bridge.mjs` betiği tarafından iHost Open API'sine "üçüncü taraf cihaz" olarak eklenmiş (üretici Cosa, model C5CTU-5V-AC, sürüm 3.4.0; değerler betikteki tanımlarla birebir aynı).
- Köprü yalnızca betik bu bilgisayarda `run` komutuyla çalışırken veri gönderir. **Şu an çalışmıyor.** Bilgisayar 21.11 00:52'de kapanıp yeniden açılmış, 02:30 ve 03:30'da uyku moduna geçmiş; prizdeyken 10 dakika boşta kalınca uyuyacak şekilde ayarlı.
- `ihost-state.json` (iHost token'ı ve cihaz seri numaraları) masaüstünde **yok**. Betik bu haliyle `run` komutunda "önce get-token ve register çalıştırın" diyerek duracak. `register` yeniden çalıştırılırsa iHost'ta **ikinci bir Cosa cihaz seti** oluşur.
- Ortam değişkenleri (COSA_EMAIL, COSA_PASSWORD, IHOST_IP) kalıcı olarak tanımlı değil. Betik her seferinde elle başlatılıyormuş.

### Cosa — Çözüm (21.11.2026, uygulandı)
- Köprü artık iHost'ta, Homebridge konteynerinin içinde 7/24 çalışıyor: `/var/lib/homebridge/cosa-bridge/`.
  - `run.sh`: köprüyü ayarlarla başlatır.
  - `keepalive.sh`: köprü çökerse 30 sn sonra yeniden başlatır.
  - `cosa.env` (yetki 600): Cosa giriş bilgileri.
  - `ihost-state.json` (yetki 600): iHost token'ı ve cihaz seri numaraları.
  - `bridge.log`: 1 MB'ı aşınca döndürülür.
- Açılışta otomatik başlatma için `/var/lib/homebridge/startup.sh` dosyasına 1 satır eklendi. Önceki hali: `cosa-bridge/startup.sh.yedek`.
- **Betikte düzeltme:** iHost 2.15.0, durum güncellemelerinde `third_serial_number` alanını zorunlu tutuyor. Betiğin 241. satırına bu alan eklendi. Değişmemiş hali: `cosa-bridge/cosa-ihost-bridge.mjs.orijinal` ve bu klasördeki `yedek-2026-11-21/`.
- 3 yeni Cosa cihazı iHost'ta çevrimiçi ve değer alıyor (21,9°C, %70, kombi kapalı, ısıtma açık).
- **Kalan işler:**
  - ~~Eski 3 çevrimdışı Cosa öğesi silinmeli~~ → silindi (kimlikler 90f88aed…, 0da8e65f…, bce23b55…). iHost'ta 28 cihaz var ve hiçbiri çevrimdışı değil.
  - ~~Yeni cihazlar Matter'da işaretlenmeli~~ → iHost, yeni "Isıtma Modu" ve "Oda Sıcaklığı ve Nem"i Matter'a kendiliğinden eklemiş; ikisi de işaretli. "Kombi Çalışıyor" (algılama sensörü) Matter'ın desteklediği türler arasında değil; eski kurulumda da yoktu.
  - Isıtma modunu iHost'tan değiştirmek kapalı (`ALLOW_CONTROL` ayarı yok); köprü sadece okuma yapıyor.
- **Güncellemeler:** Homebridge Docker imajı 2026-11-15'e, Node.js v22.23.5'e güncellendi; HomeKit eşleşmesi korundu.

### go2rtc Güvenliği — Uygulandı (21.11.2026)
- `go2rtc.yaml` dosyasına `api: username/password` eklendi; şifreyi kullanıcı kendisi girdi. Önceki hali: `yedek-2026-11-21/go2rtc.yaml`.
- Doğrulama: `/api`, `/api/config` ve `/api/streams` şifresiz erişimde artık **401** döndürüyor. Xiaomi token'ı ve ayarlar ağdan şifresiz okunamıyor.
- RTSP (8554) bilerek şifresiz bırakıldı, çünkü `kapi` akışını bir RTSP istemcisi (büyük ihtimalle iHost "KAPI KAMERASI") kullanıyor. 4 akışın dördü de RTSP DESCRIBE'a 200 OK veriyor: kapi/cocuk_odasi H.264, ust_kat/yatak_odasi H.265.
- **Mi Home şifresi ve token yenilemesi (12:25'te tamamlandı):**
  - Kullanıcı Mi Home şifresini değiştirdi; eski token Xiaomi tarafından reddediliyor (401), yani sızma riski kapandı.
  - Kullanıcı go2rtc → add → Xiaomi'den yeni şifre ve doğrulama koduyla giriş yaptı; yeni token kaydedildi (özet `B9A899A7…`, eskisi `08F75E62…`).
  - go2rtc yeni token'ı bellekte kullanmadığı için iHost'tan yeniden başlatıldı. Sonrasında 4 akışın dördü de gerçek video veriyor (5 sn'de 52–117 KB).
  - Ara adımda çocuk odası ve yatak odası kameralarının fişleri kapatılıp açıldı; sorun token'dı, fişler etkisizdi.
- **Kalan:**
  - RTSP'ye de şifre eklenmesi, iHost'taki kamera adresinin güncellenmesiyle birlikte ayrıca planlanmalı.

### Kamera Wi-Fi İncelemesi (21.11.2026, 12:33–12:38, salt okuma)
| Kamera | Bağlı olduğu yer | Sinyal / hız | Ping kaybı (5 dk) | En yüksek gecikme |
|---|---|---|---|---|
| Üst kat .126 | Modem 2.4 GHz kanal 10 | 62 / 72 Mbps | %1 | 35 ms |
| Kapı .127 | Huawei AP (.113) | — | %3 | 361 ms |
| Çocuk odası .138 | Huawei AP (.113) | — | %5 | 172 ms |
| **Yatak odası .140** | Modem 2.4 GHz kanal 10 | **38 / 6 Mbps** | **%9** | 275 ms |

- Yatak odası kamerası Wi-Fi'dan düşmüyor (164 dk kesintisiz bağlı), ama zayıf sinyal yüzünden bağlantı hızı 6 Mbps'e inmiş; paket kaybı ve görüntünün gidip gelmesi bundan kaynaklanıyor.
- Huawei AP'nin yönetim sayfası ana ağdan kapalı (80/443/8080 portları kapalı). Kanalı Huawei AI Life uygulamasından görülebilir. Eski yer imi .110 artık "Dış Kamera Fişi"ne ait.
- Öneri: Yatak odası kamerasına daha yakın bir erişim noktası (mesh / tekrarlayıcı) eklemek ya da kamerayı yaklaştırmak. Modem ve Huawei'nin 2.4 GHz kanallarının çakışmaması (1 / 6 / 11) kontrol edilmeli. Kanal değişikliği modem ayarı olduğu için onay gerekir.

### Kameralar iHost ve iHost Cast'e Eklendi (21.11.2026)
| iHost adı | RTSP adresi | Oda | iHost'ta oynatma |
|---|---|---|---|
| 🎥 ÇOCUK ODASI KAMERASI | rtsp://127.0.0.1:8554/cocuk_odasi | ÇOCUK ODASI | ✔ 640×360 |
| 🎥 YATAK ODASI KAMERASI | rtsp://127.0.0.2:8554/yatak_odasi | YATAK ODASI | ✔ 640×360 (H.265 sorun çıkarmadı) |
| 🎥 ÜST KAT KAMERASI | rtsp://127.0.0.3:8554/ust_kat | HOLL | ✔ 640×360 (H.265 sorun çıkarmadı) |
- Not: iHost, aynı IP:port'u kullanan ikinci bir RTSP kamerasını "Device already exists" diyerek reddediyor; Kapı Kamerası 192.168.1.112:8554'ü kullandığı için yeni kameralarda iHost'un kendi loopback adresleri (127.0.0.1/2/3) kullanıldı. Hepsi aynı go2rtc'ye çıkıyor.
- iHost Cast panosu "🏛 HOŞ GELDİNİZ !!! 🏛": 26 → 29 cihaz; 3 yeni kamera eklendi, diğer seçimler değişmedi. Ardından 3 yeni Cosa cihazı da eklendi: 29 → 32 cihaz. Panoda görünüyorlar (Isıtma Modu "On", oda sıcaklığı grafiğiyle birlikte). Kullanıcı onayıyla köprüde kontrol açıldı (`bridge.conf`'a `ALLOW_CONTROL=1`; önceki hali `bridge.conf.yedek`). Köprü "Kontrol: AÇIK" ile yeniden başladı. Webhook (192.168.1.112:8765) erişilebilir ve geçersiz komutu doğru biçimde reddediyor. Isıtma Modu kapatılırsa termostat "frozen" (donma koruma), açılırsa "home" (manuel) moduna geçer. **Gerçek test (13:15):** iHost'tan kapatıldı → Cosa `option: frozen`; yeniden açıldı → Cosa `option: home`. Kontrol çalışıyor. **Yan etki:** Testten önce termostatın modu `station` idi; köprü açma/kapama yaparken modu `manual` olarak ayarlıyor, bu yüzden test sonrası mod `manual` kaldı. Önceki mod Cosa uygulamasından geri alınmalı. Köprünün açma/kapama mantığı da her seferinde `manual` moda geçiriyor; bu, Cosa'nın otomatik / program modunu bozabilir.
- `station` modunu API'den geri yazmak denenmedi: Homebridge Cosa eklentisi de yalnızca `manual` kullanıyor, `station` için belgelenmiş bir çağrı yok. Ayrıca art arda yapılan okuma girişleri Cosa'da "code 100" hatası verdi ve köprünün oturumunu geçici olarak bozdu (köprü 1 dk içinde kendini toparladı). Kullanıcı onayıyla kontrol yeniden kapatıldı (`ALLOW_CONTROL=0`, 13:22); köprü "Kontrol: KAPALI (sadece okuma)" ile çalışıyor ve güncellemeler iHost'a gidiyor. Termostat modunun (`manual` → önceki mod) Cosa uygulamasından kullanıcı tarafından geri alınması bekleniyor. Bu, **aynı Cosa hesabını kullanan birden fazla istemcinin (Homebridge Cosa eklentisi + köprü) birbirinin oturumunu düşürebildiğini** gösteriyor. Ara sıra görülen "authToken yok" ve "code 100" hatalarının kaynağı bu olabilir.
- eWeLink CAST (bulut, cast.ewelink.cc): "🏠 HOŞ GELDİNİZ !!! 🏠" panosu (22 cihaz). Panoda yalnızca SONOFF KAMERASI var. eWeLink Web'de (web.ewelink.cc) cihaz ekleme yok. Tools → Camera Viewer yalnızca eWeLink kameralarını listeliyor (SONOFF KAMERASI; "EV TABLETİ" desteklenmiyor). RTSP/ONVIF kamera ekleme seçeneği yok. **Sonuç:** Xiaomi kameraları eWeLink bulutuna ve eWeLink CAST'e eklenemiyor; kameralar için iHost Cast kullanılmalı.
- eWeLink hesabında "Cosa Isıtma Modu" adlı, çevrimdışı ve "Unassigned" bir öğe görünüyor; büyük ihtimalle iHost'tan silinen eski öğenin buluttaki kopyası. İncelendi: Matter cihazı (hub: 🖥️ EV TABLETİ, kimlik ac8c0006df); senaryoda ve CAST'te kullanılmıyor. Kullanıcı silinmesini onayladı, ancak eWeLink Web'de bu cihaz için silme seçeneği yok. Silme işlemi eWeLink uygulamasından yapılmalı (cihaz → ayarlar → Cihazı sil).

## Hâlâ Doğrulanamayanlar
- iHost içindeki servis ve başlangıç uygulaması listesi, sistem logu ("Download logs" bir dosya indirmesi olduğu için yapılmadı)
- Homebridge'in tam log geçmişi (arayüz yalnızca son satırları gösterdi) ve Child Bridge durumu
- Zigbee cihaz başına bağlantı kalitesi (LQI)
- Huawei AP'ye bağlı istemcilerin sinyal güçleri
