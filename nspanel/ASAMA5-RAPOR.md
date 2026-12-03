# NSPanel EU · Aşama 5 Raporu (2026-12-03) — Kablosuz aktarım ve geri dönüş planı

**Yalnız araştırma ve hazırlık.** NSPanel'e bağlanılmadı, dosya gönderilmedi (ping/port taraması bile yapılmadı), firmware yüklenmedi.
Node-RED'e deploy yok, iHost/IP/DHCP/ağ ayarı yok, mevcut çalışan dosyalar değişmedi.
Kaynaklar: halka açık topluluk belgeleri (blakadder, NSPanel-Easy, Tasmota, forumlar) ve önceki raporlarımız. Panelden hiçbir şey okunmadığı için **panelin firmware sürümü ve ekran modeli hâlâ bilinmiyor** (bkz. 2 ve 8).

## 0. Özet (3 satır)

1. **USB/seri kablo olmadan ilk yükleme için belgelenmiş güvenilir bir yol bulunamadı.** Orijinal eWeLink yazılımı başka firmware'i Wi-Fi'dan kabul etmiyor; NSPanel'de "DIY modu" bulunamadı. İlk yükleme **5 pimli seri bağlantıyla** (3,3 V USB-TTL) yapılır. Tasmota çalışmaya başladıktan sonra **her şey Wi-Fi'dan** yapılır: Berry dosyası (.be), ekran dosyası (.tft), Tasmota güncellemesi.
2. **Orijinale tam dönüş şu an doğrulanamaz ve garanti edilemez.** ESP32 tarafı için kendi yedeğimiz yeterli (yükleme öncesi alınırsa). **Ekranın orijinal dosyası (stock TFT) yedeklenemiyor ve elimizde yok** — Sonoff'un özel yazılımı, kimse yasal olarak dağıtmıyor. Bizim ekran dosyamız yüklenince orijinal ekran yazılımı geri gelmez.
3. Paneli yine de her zaman **çalışır duruma** getirebiliriz (Tasmota + kendi ya da topluluk ekran dosyası); bu "orijinal" değil, "kurtarılmış" durumdur. Karar sizde (bkz. 9).

## 1. USB kablosuz (Wi-Fi/LAN) aktarım mümkün mü?

| Yol | Sonuç | Kanıt / not |
|---|---|---|
| A. Orijinal firmware'e Wi-Fi'dan (OTA) Tasmota yükleme | **Hayır** | Blakadder ve bulduğum tüm kılavuzlar kurulum yöntemini "USB to Serial" yazıyor; stok firmware'in Wi-Fi'dan başka firmware kabul ettiğine dair kaynak yok. (Bir forum yazısında NSPanel .bin dosyasının OTA ile yüklenmesinde "invalid signature" hatası geçiyor, bağlamı belirsiz.) |
| B. eWeLink "DIY modu" | **Bulunamadı** | NSPanel EU için DIY modu belgesi/örneği çıkmadı. (Eski ESP8266 Sonoff'ların SonOTA yöntemi ESP32'de geçerli değil — benim çıkarımım.) |
| C. "Sonoff destek OTA uyumluluk denetimini kapatılabilir dedi" (forum) | **Doğrulanamadı** | Tek kullanıcı iddiası, adım yok. Denenmeyecek. |
| D. **Seri bağlantı (3V3, RX, TX, GPIO0, GND)** | **Çalışan yol** | Blakadder: panel tabandan çıkarılır, alttan iki vida, plastik kapak kalkar, beş pim görünür. `tasmota32-nspanel.factory.bin` (güncel Tasmota 16.0.0 sürümünde mevcut, doğrulandı) Chrome'dan Tasmota Web Installer ile ya da esptool ile yazılır. |

**Tasmota çalıştıktan sonra tamamen kablosuz olanlar** (kaynak: blakadder + Pekaway kılavuzu):
- `.be` dosyası: Tasmota web arayüzü → *Consoles → Manage File System → Choose file → Start Upload*, ya da `UrlFetch <adres>`.
- `.tft` ekran dosyası: konsoldan `FlashNextion <http-adresi>` (bkz. 4).
- Tasmota'nın kendisi: *Firmware Upgrade* ile OTA.

## 2. Mevcut yazılım ve firmware nasıl korunuyor?

**Bilinenler (önceki pasif gözlemden):** orijinal eWeLink firmware, eWeLink bulutuna bağlı, cihaz no `10015ceabc`, tür `multifun_switch`, IP .134, MAC `7c:87:ce:c8:26:fc` (Espressif). iHost listesinde NSPanel görünmüyor (yani iHost'a bağlı değil). **Sürüm numarası bilinmiyor.**

**Sürümü öğrenme (değişiklik yok):** eWeLink uygulamasında cihaz → Ayarlar → cihaz bilgisi/firmware sürümü (sizin telefonunuzdan). Ayrıca flash dökümünden okunur (aşağıda).

**Korumanın üç parçası:**

| Parça | Nasıl korunur | Durum |
|---|---|---|
| ESP32 firmware + cihaza özgü kimlik | `esptool read_flash 0x0 0x400000` ile **4 MB tam döküm, iki kez**, ikisinin SHA-256'sı aynı olmalı. Her panelin kimlik bilgisi kendi flash'ında; başka panelin kopyası eWeLink'te reddediliyor → **yedek yalnız bu panelden, yüklemeden önce** alınabilir. | **Hazırlık yapıldı:** `araclar\dump-dogrula.mjs` (boyut, imza, iki okumanın aynılığı) — sentetik dosyalarla denendi. Panelden henüz bir şey okunmadı. |
| Ekran (TJC/Nextion) orijinal TFT'si | **Geri okunamıyor** (NSPanel-Easy belgesi: ekran okunamaz). Resmî dosya Sonoff'un; açık depoda yok. Tek yol: Itead/Sonoff destekten **EU ekran dosyasını istemek**. | **Elimizde yok. Açık risk.** |
| Wi-Fi ve kimlik bilgisi | Döküm Wi-Fi parolanızı ve cihaz kimliğini **içerir** → `nspanel\gizli\` (git dışı) + ayrı çevrimdışı kopya; asla paylaşılmaz. | `.gitignore` `**/gizli/` zaten var. |

Not: ekranı hiç değiştirmezsek ekran yazılımı olduğu gibi kalır, ama o zaman bizim arayüzümüz olmaz.

## 3. Orijinal Sonoff yazılımına dönüş: yöntem ve **doğrulama durumu**

Yöntem (kaynaklar tutarlı): (1) orijinal TFT'yi ekrana yükle (Tasmota Wi-Fi'ı ile ya da seri), (2) ESP32'ye kendi yedeğini seri bağlantıyla yaz: `esptool write_flash 0x0 <yedek.bin>`, (3) panel yeniden eWeLink'e eşlenir.

| Basamak | Doğrulandı mı? |
|---|---|
| ESP32 yedeğini yazmak (4 MB) | Yöntem iyi biliniyor (esptool). **Bu panelde denenmedi.** Yazmadan önce `dump-dogrula` ile tutarlılık denetimi var. |
| Orijinal TFT'yi bulmak | **Hayır.** Eski paylaşım bağlantıları kaldırılmış; "Model does not match" bildirimleri var. Resmî kaynak yok. |
| Ekranın, orijinal TFT olmadan eWeLink firmware'iyle çalışması | **Hayır.** Bizim TFT'miz NSPanel JSON protokolünü bilmiyor; stok ESP32 firmware'i ekranı sürmez. |
| Garanti/destek | Tasmota'ya geçince garanti biter. |

**Dürüst sonuç: "orijinale %100 dönüş" bugün doğrulanmış bir yol değil.** Garantiye yakın hâle getirmek için: önce destekten EU stok TFT'yi talep edip **dosyayı elinize geçirmeden ekranı değiştirmemek**. Ya da riski bilerek kabul etmek.

## 4. Ekran dosyası (.tft) aktarımı

Mevcut dosya: `tjc\derleme\soner_nspanel.tft` (997.380 B, SHA-256 `9355E74D…12FF`, başlıkta 480×320, model **TJC4832T135_011**).

| Yöntem | Gereksinim | Risk | Geri dönüş |
|---|---|---|---|
| **T1. Wi-Fi: konsoldan `FlashNextion http://<PC>:8099/soner_nspanel.tft`** | Tasmota çalışıyor; ekran **5 V** ile beslenmiş (baz/5 V pim); `FlashNextion` komutunu veren **Berry sürücüsü** (topluluk sürücüsünde var, **bizim sürücüde yok**); dosyayı sunan HTTP sunucusu. | Yükleme yarıda kesilirse ekran boş/yanlış kalabilir; ağ yoğunsa zaman aşımı; "Model does not match" (model uyuşmuyor); ekranda "Active Reparse" (`recmod=1`) açıksa yükleme engellenir — bizim `program.s` bunu açmıyor. | Aynı komutla yeniden yükle; düşük baud; önce küçük "blank" TFT; olmazsa T2. |
| **T2. Seri: USART HMI ile PC'den "İndir"** | USB-TTL; ekran bağlantısı açık; ESP32 devre dışı (blakadder: GPIO0 toprağa, ekran RST yüksek); USART HMI (kurulu). | Panelin tamamen açılması, 230 V riski (şebekeden ayrık), kablo hatası. | Aynı yöntemle yeniden. En sağlam yol. |
| T3. eWeLink/stok yoldan | — | Yok | Yok |

- **Dosyayı sunma:** iHost'a koymadan, PC'den geçici sunucu: `node araclar\tft-sun.mjs` (hazırlandı, **yalnız localhost'ta denendi**: tam indirme, `Range` kısmi indirme, `HEAD`, yanlış yol 404, aralık dışı 416, SHA-256 birebir). Yalnızca bu dosya, yalnız ev ağı, 20 dk sonra kendiliğinden kapanır. Node-RED'deki `/nspanel/tft` yolu kullanılmaz (iHost'a dosya yazmak gerekirdi).
- **Model riski:** blakadder'ın panelinde ekran kendini `NX4832F035_011C` olarak tanıttı; bizim dosya **TJC4832T135_011** için derlendi. **Gerçek ekranın modeli** panelde `comok` yanıtıyla okunana kadar bilinmez. Uyuşmazsa yükleme reddedilir (zararsız), ama dosyayı o modele göre yeniden derlemek gerekir (USART HMI'de NX modelleri yok; Nextion Editor gerekebilir).
- **Önce küçük deneme:** gerçek yüklemeden önce çok küçük bir "blank" TFT ile yükleme zincirini denemek (NSPanel-Easy önerisi). Bu da ekranı değiştirir → T1 ile aynı onay.

## 5. Berry dosyası (.be) aktarımı

Mevcut: `berry\soner_nspanel.be` (Aşama 4, UTF-8 `tr()`), `autoexec.be` ile `load("soner_nspanel.be")`.

| Yöntem | Gereksinim | Risk | Geri dönüş |
|---|---|---|---|
| **B1. Tasmota web arayüzü: Consoles → Manage File System → Upload** | Tasmota çalışıyor, tarayıcı. | Hatalı dosya açılışta Berry hatası verir; panel çökmez (röleler/tuşlar Tasmota çekirdeğinde). | Dosyayı sil / eskisini yükle; `autoexec.be`'yi sil → sürücü yüklenmez. |
| B2. Konsolda `UrlFetch http://<PC>:8099/...` | Aynı sunucu betiği bu yol için genişletilmeli (şu an yalnız .tft). | Aynı | Aynı |
| B3. Seri | Gerekmez | — | — |

Dikkat noktaları:
- Tasmota'da **SerialBridge (SerBr) GPIO16/17'ye atanmamalı**; sürücümüz `serial(17,16,…)` açıyor, çakışır.
- Şablonda GPIO4 "Output Lo" (ekran gücü), Röle1=GPIO22, Röle2=GPIO19, Tuş1=GPIO14, Tuş2=GPIO27, buzzer=GPIO21, ADC sıcaklık=GPIO38 (blakadder şablonu). Şablon girilmezse **ekran siyah kalır**.
- `SetOption65 1` (Pekaway önerisi): açma-kapama ile kurtarma moduna girmeyi kapatır; karar ayrı.
- `FlashNextion` bizim sürücüde yok. İki seçenek: (a) topluluk sürücüsünü **geçici** yüklemek (okunup güvenlik denetiminden sonra), (b) Nextion yükleme protokolünü Berry'de biz yazmak (ayrı aşama, ayrı test). Üçüncü taraf kodu okumadan yüklenmez.

## 6. iHost ve Node-RED'in korunması

| Konu | Plan |
|---|---|
| Şu anki durum | NSPanel Node-RED sekmesi **yüklü değil** (`node-red\flow.json` yalnız dosya). iHost'ta NSPanel yok. Tüm cihazlar ve otomasyonlar olduğu gibi. |
| Panelin yeni yazılımı | Yalnız **HTTP**: panel → `http://192.168.1.112:1880/nspanel/api/*`. MQTT/yeni eklenti yok → iHost'a ek yok. |
| Node-RED'e eklenecek tek şey | **Ayrı yeni sekme** "NSPanel" (mevcut hiçbir akışa dokunmaz; mevcut `/panel/api/*`'yi yalnız çağırır). Deploy yalnız panel çalışır hâle gelince, ayrı onayla; önce akış yedeği alınır. |
| Geri alma | `DELETE /flow/<yeni-sekme-id>` + önceki akış yedeği. iHost tarafında yapılacak bir şey yok. |
| Yetki | `/nspanel/api/komut` yalnız izinli cihazlar ve yalnız 192.168.1.x'ten; iHost token'ı panele **verilmez**. |
| eWeLink | Tasmota'ya geçince panel eWeLink'ten çıkar (zaten iHost'ta yok). eWeLink uygulamasındaki NSPanel sahneleri çalışmaz; **kullanıcı eWeLink'te NSPanel'li sahne var mı kontrol etmeli**. |
| Ağ | IP/DHCP ayarı değişmez. Tasmota ilk açılışta Wi-Fi kurulum ağı açar; **Wi-Fi parolasını siz girersiniz** (ben girmem). Aynı MAC ile aynı IP'yi (.134) alması beklenir, garanti değil. |

## 7. Türkçe UTF-8 karakterlerinin gerçek panelde test planı

PC'de yapılanlar: simülatör (4 sayfa, Aralık/Şubat/Çarşamba/Açık…), 132 test (bayt bayt aynı geçiş, çift kodlama yok).

Panelde (her adım ayrı onaydan sonra, sırayla; biri başarısızsa durulur):

| # | Adım | Geçti sayılması için |
|---|---|---|
| 1 | Ekran modeli (`comok` yanıtı) ve TFT model eşleşmesi | Yanıt `TJC4832T135_011…`; aksi hâlde **dur** |
| 2 | Yükleme sonrası ekran açılışı | `ana` sayfası görünür, `P:ana` konsola düşer |
| 3 | Statik harf testi: `t_tarih` için `ÇĞİÖŞÜçğıöşü°·` (f16) ve gece sayfasında (f24) | Dokuz harf de doğru; "Ã Ä Å Â" kalıntısı yok |
| 4 | Gün ve ay adları: 7 gün + 12 ay (Perşembe, Ağustos, Şubat, Çarşamba…) | Hepsi okunur |
| 5 | Dinamik metinler: `21,4°`, `Nem %62`, `%60 açık`, `Açık`, `Kapalı`, `ÇOCUK` | Aynen |
| 6 | Olumsuz test: `é`, `€` | Yalnız `?` görünür, ekran donmaz |
| 7 | Bayt kanıtı: `tr()` çıktısı hex olarak Tasmota günlüğüne yazılır | UTF-8 baytlarıyla birebir (ör. `İ`=C4 B0, `ş`=C5 9F) |
| 8 | Dokunma: 23 tuşun her biri günlükte `D:…` | Röle tuşları yalnız yerel (avizeler), diğerleri komut üretir ama **ilk testte iHost'a gönderilmez** |
| 9 | Gece modu: 60 sn sonra `gece`, dokununca `ana`, parlaklık 8/30 | Beklendiği gibi |
| 10 | Kanıt | Sizin çekeceğiniz ekran fotoğrafı + günlük çıktısı rapora eklenir |

Gerçek Berry kodu bu bilgisayarda çalıştırılamadığı için adım 7 ve sonrası **panelde ilk kez** çalışacak; test sürücüsü (yalnız yazıyı gönderen küçük dosya) yükleme aşamasında hazırlanıp onaya sunulur.

## 8. Başarısızlık ve kurtarma planı

| Olay | Belirti | Kurtarma | Risk sonrası |
|---|---|---|---|
| Seri bağlantı kurulamıyor | esptool bağlanamıyor | GPIO0 toprağa, 3,3 V (5 V değil!), TX/RX çapraz, kablo kısa; panel **şebekeden ayrık** | Hiçbir şey değişmedi |
| Yedek alınamadı/tutarsız | `dump-dogrula` ✗ | Yedek alınmadan **yükleme yapılmaz** | Dur |
| Tasmota yazıldı, açılmıyor/boot döngüsü | LED/ekran yok | Güç çevrimi (blakadder: standart Tasmota32 yapılarında yumuşak sıfırlamada boot döngüsü hatası var; güç çevrimi çözer), yeniden yaz, olmazsa yedeği geri yaz | Orijinal ESP32 geri gelir |
| Ekran siyah | Tasmota açık, ekran boş | Şablon + GPIO4 (Output Lo) + **5 V** besleme | Düzelir |
| TFT yüklemesi yarıda | Ekran boş / takılı | Aynı komutla tekrar; düşük baud; blank TFT; olmazsa T2 (seri, USART HMI) | Ekran her zaman yeniden yüklenebilir |
| "Model does not match" | Yükleme reddi | Ekran modelini oku, dosyayı o modele göre derle | Ekran değişmeden kalır |
| Türkçe harfler bozuk | `?`/yanlış sembol | `tr()` yedeğini yükle (`yedek\soner_nspanel.be.asama4-oncesi…`), testleri yeniden çalıştır | Yalnız yazı etkilenir |
| Wi-Fi gidiyor | Panel ağda yok | Tasmota kurtarma ağı; röleler ve tuşlar **yerel** çalışmaya devam eder | Avizeler tuşla çalışır |
| Berry hatası | Sürücü yüklenmiyor | `autoexec.be`'yi sil, yeniden başlat | Tasmota çekirdeği çalışır |
| Panel tamamen bozuldu | — | Yedek ESP32 imajını yaz + **stok TFT** (yoksa topluluk/blank TFT) | **Orijinal ekran dönmeyebilir (madde 3)** |

Her yazma işleminden önce: yedek alınmış ve doğrulanmış, panel şebekeden ayrık, adım adım onay.

## 9. Sizden gereken kararlar ve sonraki adım

1. **Ekran riskini kabul ediyor musunuz** (stok TFT yoksa orijinal ekrana dönüş yok), yoksa önce Itead/Sonoff destekten EU TFT mi istenecek?
2. Seri kablo/gereksinim: **USB-TTL 3,3 V (CP2102/CH340/FTDI), 5 dişi-dişi jumper, küçük tornavida/açma aracı**; esptool için (Python yok) Espressif'in bağımsız `esptool` Windows sürümü ya da Chrome'dan Tasmota Web Installer — hangisi tercih edilir?
3. `FlashNextion` için: topluluk sürücüsü mü, kendi yazacağımız mı?
4. eWeLink'te NSPanel'e bağlı sahne/otomasyon var mı?

Önerilen sıra (hepsi ayrı onay): ① eWeLink'ten sürüm ve sahne kontrolü (sizde) → ② stok TFT talebi → ③ yedek (panel sökülür, iki dump, doğrulama) → ④ Tasmota yükleme → ⑤ `.be` (B1) → ⑥ ekran modelini oku → ⑦ küçük deneme TFT → ⑧ bizim TFT (T1) → ⑨ UTF-8 testleri → ⑩ Node-RED sekmesi.

## 10. Bu aşamada eklenen dosyalar

| Dosya | Amaç |
|---|---|
| `ASAMA5-RAPOR.md` | Bu rapor |
| `araclar\tft-sun.mjs` | TFT'yi ev ağında geçici sunar (yalnız localhost'ta denendi, sonra kapatıldı) |
| `araclar\dump-dogrula.mjs` | ESP32 yedeğini doğrular (sentetik dosyalarla denendi) |

Mevcut dosyalar değişmedi. Deploy, bağlantı, yükleme yok.

## Kaynaklar

- [Hacking the Sonoff NSPanel – blakadder](https://blakadder.com/nspanel-hacking/) (yedek, ekran protokolü, seri yükleme)
- [Tasmota NSPanel şablonu – blakadder](https://templates.blakadder.com/sonoff_NSPanel) (kurulum yöntemi: USB-seri, pinler, .be yükleme)
- [Tasmota ESP32 sürüm dosyaları](https://ota.tasmota.com/tasmota32/release/) (`tasmota32-nspanel.factory.bin`, 16.0.0)
- [Pekaway: NS Panel + Tasmota](https://pekaway.de/en/blogs/tutorials/sonoff-ns-panel-wifi-touchscreen-v1-0) (Web Installer, `UrlFetch`, `FlashNextion`)
- [masto/NSPanel-Demo-Files #4](https://github.com/masto/NSPanel-Demo-Files/issues/4) (orijinal TFT/firmware geri dönüş sınırları)
- [NSPanel-Easy #618](https://github.com/edwardtfn/NSPanel-Easy/pull/618) (kendi yedeği şart; ekran okunamaz; kimlik bilgisi)
- [NSPanel-Easy TFT yükleme sorun giderme](https://edwardtfn.github.io/NSPanel-Easy/tft_upload.html) ("Model does not match", reparse modu)
- [NSPanel HA forum başlığı](https://community.home-assistant.io/t/sonoff-nspanel-by-itead-smart-scene-wall-switch-based-on-esp32-and-custom-nextion-touch-screen-panel-display-non-pro-variant/332962) (topluluk deneyimleri; bazı bilgiler 2021–2024 tarihli)

Sınır: kaynakların çoğu 2021–2024'e ait; 2025–2026'da çıkmış donanım revizyonlarında flash şifreleme/secure boot olup olmadığı **doğrulanamadı** (panelin kendisi açılmadan bilinemez).
