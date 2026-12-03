# NSPanel EU · Aşama 5.1 — Kablosuz ilk yükleme alternatifleri (2026-12-03)

**Yalnız okuma/araştırma.** Panele bağlanılmadı, ağ taraması yapılmadı, dosya yüklenmedi, güvenlik açığı denenmedi veya istismar edilmedi, firmware'e dokunulmadı. iHost ve Node-RED değişmedi.
Yalnız halka açık sayfalar okundu. **NSPanel Pro** yöntemleri (ADB/geliştirici modu, Pro API'si, Pro OTA beyaz listesi) bu cihaz için **geçerli sayılmadı**; kaynaklarda geçtiği yerlerde elendi.
Hedef cihaz: orijinal Sonoff **NSPanel EU (E32-MSW-NX)**, ESP32-D0WD-V3 (stok firmware adı `FWPNL-E32NSP-NSPANEL-ESP32D0WDV3`).

## 1. Sonuç (kısa)

- **Bugün, NSPanel EU için kullanıcının güvenle uygulayabileceği, belgelenmiş kablosuz ilk yükleme yöntemi yok.** Bulduğum her kurulum kılavuzu (2026 Ekim tarihli OHpanel dâhil) ilk yüklemede **bir kez 3,3 V USB-seri bağlantı** istiyor.
- **Tek ciddi araştırma ucu:** Firmware Liberator projesi, cihazın kendi güncelleme mekanizmasıyla Wi-Fi'dan Tasmota/ESPHome yükleyebiliyor (başka Sonoff modelleri için) ve **NSPanel'i araştırmış**; durumu bugün **"Not supported yet"** (desteklenmiyor). Engel: NSPanel'in güncelleyicisi 3 kayıt istiyor (ESP32 uygulaması + **iki ekran görüntüsü**); ekran kayıtları gerçek paneli yanlış hâlde bırakabiliyor. Yani **teorik olarak mümkün, şu an çalışmıyor, denenmemiş ve riskli.**
- **Yeni, Aşama 5'i etkileyen bilgi:** O araştırmaya göre Sonoff'un kendi güncelleme paketinde iki ekran görüntüsü (`HMIX120`, `HMIX86`) var. Bu, "stok TFT bulunamıyor" sorununun bir çözüm ucu olabilir; **tek kaynak, doğrulanmadı.**

## 2. Sınıflandırma

Etiketler: **Gerçekten mümkün** · **Teorik olarak mümkün** · **Doğrulanmamış** · **Mümkün değil** (NSPanel EU için).

| # | Yöntem | Sınıf | Gerçek NSPanel EU desteği / kanıt |
|---|---|---|---|
| 1 | Resmî eWeLink güncellemesiyle (OTA) özel yazılım | **Mümkün değil** | Resmî güncelleme yalnız Sonoff'un kendi paketi. Resmî DIY belgesi de "resmî firmware güncellemesi yalnız eWeLink uygulamasında" diyor. |
| 2 | eWeLink **DIY modu** / yerel API ile yükleme | **Mümkün değil** | Sonoff'un resmî DIY desteği listesi: BASICR3, RFR3, MINIR2, MINIR3, D1, SPM-Main, B02/B05-BL ampulleri. **NSPanel yok.** (Tasmota'nın "Sonoff-DIY OTA" yöntemi de bu listedeki ESP8266 cihazlar içindir.) |
| 3 | eWeLink **açık API / CUBE / geliştirici araçları** | **Mümkün değil** | Entegrasyon içindir (cihaz okuma/kontrol); özel firmware yükleme yok. "Özel cihaz" desteği de kısıtlı (CoolKit'e özel başvuru). NSPanel Pro API'si bizim cihaz için geçersiz. |
| 4 | Cihazın kendi güncelleme emrini **sahip hesabıyla** kullanma (Firmware Liberator yolu): eWeLink hesabınız cihaza "şu adresten şu SHA-256'lı dosyayı indir" der | **Teorik olarak mümkün** | Proje bu yöntemi başka Sonoff modelleri için sunuyor (listede S60, POW Elite, DUALR3, BASICR4…; her modelin durumu ayrı, "Supported" yalnız gerçek cihazda dönüştürülüp bildirilenler) ve geri dönüş yedeği alıyor. **NSPanel durumu: "Not supported yet".** Stok güncelleyici başlığı okuyunca tek kayıtlı dosyayı reddediyor: **3 kayıt şart** (ESP32 uygulaması + `HMIX120` + `HMIX86` ekran görüntüleri). Ekran kayıtları, içerik doğrulanmadan ekranı **Nextion firmware-yükleme moduna** alıyor → sahte/boş kayıtla ekran kullanılmaz olabilir. Gerçek ekran görüntüleri ve gerçek panel gerekiyor. NSPanel için başarılı bir dönüşüm bildirimi bulamadım. |
| 5 | ESP32 mevcut firmware'inin **OTA önyükleyici desteği** | **Teorik olarak mümkün** | Aynı araştırmaya göre stok uygulamada **secure boot / flash şifreleme kodu yok**; flash'ta iki firmware yuvası ve `otadata` var (4 MB). Donanım olarak OTA ile yeni uygulama yazılabilir. Ama kapı #4'teki güncelleyici biçimi. Bu bizim panelde doğrulanmadı (panelden okuma yok). |
| 6 | NSPanel EU'ya özel **belgelenmiş** kablosuz ilk yükleme | **Mümkün değil** | blakadder (kurulum yöntemi: "USB to Serial"), NSPanel-Easy/ESPHome (ilk yükleme seri, sonra OTA), OHpanel (Ekim 2026: "ilk kurulum için bir kez 3,3 V USB-seri adaptör, panel açılır; sonrası Wi-Fi"), NxPanel (önce Tasmota gerekir). |
| 7 | Seri bağlantı sonrası kablosuz her şey (Tasmota/ESPHome/OHpanel) | **Gerçekten mümkün** | Kaynaklarla tutarlı. İlk yükleme hariç hepsi Wi-Fi. |
| 8 | Tasmota yerine **ilk kurulumu kablosuz** destekleyen başka firmware (ESPHome, OHpanel, NSPanel-Easy, NxPanel, OpenBeken, Lovelace UI) | **Mümkün değil** | Hiçbirinde NSPanel EU için kablosuz ilk kurulum yok; hepsi seri ister (ESPHome IO0→GND kılavuzu dâhil). |
| 9 | Sonoff/Itead **resmî destek**ten alternatif (özel firmware, stok TFT, DIY modu açma) | **Doğrulanmamış** | Resmî bir "özel firmware" tutumu, destek adresi veya stok TFT indirme sayfası bulunamadı. Bir forum yorumu "Sonoff destek OTA uyumluluk denetimini kapatabilir" diyor; **kaynak/adım yok**. Destek adresini doğrulayamadım (eWeLink uygulaması → Yardım, forum.ewelink.cc, Itead mağaza desteği denenebilir). |
| 10 | Yazılım **hiç değiştirilmeden** (stok firmware) iHost cihazlarını NSPanel'de göstermek (eWeLink widget/sahne) | **Doğrulanmamış** | Stok NSPanel eWeLink cihaz/sahnelerini gösterir; iHost cihazlarının eWeLink uygulamasına yansıyıp widget olarak seçilip seçilemeyeceği **denenmedi**. Özel tasarımımız olmaz. |
| 11 | USB-TTL **satın almadan**: evdeki bir ESP32/ESP8266 geliştirme kartının USB-seri çipini köprü olarak kullanmak | **Gerçekten mümkün** (genel teknik) | Bu çalışmada kaynakla doğrulamadım; 3,3 V mantık şart, kartın EN pimi toprağa bağlanır. 5 V'luk Arduino kartları (Uno vb.) ESP32'ye **zarar verir**, kullanılmaz. Evde böyle bir kart var mı bilmiyorum. |
| 12 | Firmware Liberator'a NSPanel **okuma (readout)** katkısı vermek | **Doğrulanmamış** | Proje "okuma verisi göndererek destek eklenmesine yardım edin" diyor. Okuma, eWeLink hesabınızla oturum açıp **panele ağdan bağlanmayı** gerektirir (bu aşamada yasak) ve üçüncü taraf araca hesap bilgisi vermek demektir. Yalnız ayrı onayla düşünülebilir. |

## 3. Bulgular (kısaca, kanıtlarıyla)

**3.1 Resmî DIY modu.** Sonoff'un DIY protokol sayfasındaki "Supported Device" tablosu: BASICR3, RFR3, MINIR2, MINIR3 (tek kanallı), D1 (dimmer), SPM-Main, B02-BL-A60/B05-BL (ampul). NSPanel listede yok. DIY modunda bile "resmî firmware güncellemesi yalnız eWeLink uygulamasında" yazıyor.

**3.2 Firmware Liberator ve NSPanel** (en önemli bulgu):
- Yöntem: sahip hesabıyla cihaza "güncelleme emri" gönderilir; cihaz adresi ve SHA-256'yı kendi doğrular; kontrol edilen hâlde cihazın kendi güncelleme mantığı kullanılır. Proje bunu "hiçbir şey taklit edilmiyor, atlanmıyor" diye anlatıyor.
- NSPanel için araştırması: cihaz emülatörde tam dökümden açılıyor; güncelleyici başlığı okuyup **kayıt sayısı 3 değilse** (`FWPNL-E32NSP-NSPANEL-ESP32D0WDV3`, `HMIX120`, `HMIX86`) dosyayı reddediyor. CRC ve sürüm sorun değil. **Gerçek engel:** ekran kayıtlarının işlenmesi, yük içeriği incelenmeden ekranı yükleme moduna sokuyor; yazılımla güvenli bir üç kayıtlı dosya yapılamıyor. Çözüm için "gerçek ekran görüntüleri + gerçek panel" gerekiyor; yazarlar bir "ekran yok" ucunu da denenmemiş bırakmış (donanım gerekir).
- Aynı sayfada NSPanel için: ekran Sonoff'un arayüzünü korur; dönüşüm sonrası tuşlar/röleler çalışır ama ekran kendi sayfanız yüklenene kadar işe yaramaz. "Geri dönüş" yedek ya da Sonoff'un resmî firmware'iyle.
- Durum rozeti (GitHub JSON): `"message": "Not supported yet"` (okundu, bugün).

**3.3 Güvenlik/sertlik.** Aynı araştırmada stok uygulamada secure boot/flash şifreleme kodu bulunmadığı belirtiliyor (panelimizde doğrulanmadı). Eski NSPanel eWeLink sürümlerinde (ör. v1.3.1) uygulama içi güncelleme sorunları forumda var; yani resmî OTA mekanizması gerçek ve kullanılıyor.

**3.4 "Kablosuz" yaygın iddiaları:**
- "Tasmota OTA ile NSPanel .bin yüklenirken invalid signature" gibi forum yorumları bağlamı belirsiz; **güvenilir yöntem sayılmadı**.
- SonOTA/Tasmota-DIY OTA: ESP8266 DIY cihazlar için.
- Resmî NSPanel Pro belgeleri (ADB, API, OTA beyaz listesi): **dışarıda bırakıldı**.

## 4. Aşama 5 ile ilişkisi

- Seri bağlantı hâlâ tek **belgelenmiş** ilk yükleme yolu. Tasmota/ESPHome/OHpanel sonrası her şey kablosuz.
- Yeni umut: Sonoff'un resmî güncelleme paketinde **stok ekran görüntüleri** (`HMIX120`/`HMIX86`) bulunduğu bildirilmiş. Doğrulanırsa "orijinal ekrana dönüş" riski azalabilir. **Henüz yok** — dosyayı bulma/ayıklama yapılmadı ve yapılırsa Sonoff'un telif/kullanım koşulları ayrıca düşünülmeli.
- Ekran modeli sorusu aynı kalıyor (iki ekran görüntüsünün olması, iki ekran donanım varyantı olabileceğini düşündürüyor; **doğrulanmadı**).

## 5. Öneri

1. **Kablosuz ilk yükleme için bugün güvenilir yol yok.** Beklemek (Firmware Liberator NSPanel desteği eklerse yeniden bakılır) ya da seri bağlantı kurmak.
2. **Satın almadan ilerlemek** istenirse: önce evde USB-seri çipli bir ESP32/ESP8266 kartı olup olmadığına bakmak (madde 11). 3,3 V ve doğru bağlantı şart. Panel sökülür, şebekeden ayrıktır.
3. **Hiç dokunmadan** devam: stok firmware'de kalıp eWeLink üzerinden sınırlı widget denemek (madde 10) — özel tasarım olmaz.
4. Hiçbir yöntemde panele ya da eWeLink hesabına şu an dokunulmayacak; her adım ayrı onay.

## 6. Yapılmayanlar / sınırlar

- Panelden hiçbir şey okunmadı; firmware sürümü, ekran modeli, secure boot/flash şifreleme durumu **bu panelde doğrulanmadı**.
- Kaynakların bir kısmı tek proje/tek yazar (Firmware Liberator) ve emülatör analizine dayanıyor; NSPanel için gerçek cihazda başarılı bir kablosuz dönüşüm **bildirilmemiş**.
- Sonoff destek adresi ve stok TFT'nin resmî erişimi doğrulanamadı.
- Hiçbir araç çalıştırılmadı, indirilmedi (yalnız sayfalar okundu); yeni kod/dosya eklenmedi.

## Kaynaklar

- [Firmware Liberator: ana sayfa ve cihaz tablosu](https://firmwareliberator.com/)
- [Firmware Liberator: Sonoff NSPanel durumu](https://firmwareliberator.com/devices/sonoff-nspanel) ("Where it stops")
- [Firmware Liberator: NSPanel araştırması](https://github.com/adamsthws/firmware-liberator/blob/main/devices/sonoff-nspanel/research.md)
- [Firmware Liberator: ne olur (güncelleme emri yöntemi)](https://github.com/adamsthws/firmware-liberator/blob/main/docs/what-happens.md)
- [Firmware Liberator: Espressif araştırması](https://github.com/adamsthws/firmware-liberator/blob/main/docs/espressif-research.md)
- [Sonoff DIY MODE API Protocol (desteklenen cihazlar)](https://help.sonoff.tech/docs/DIY-MODE-API-PROTOCOL)
- [OHpanel duyurusu (ilk yükleme seri, Ekim 2026)](https://community.openhab.org/t/ohpanel-open-source-firmware-for-the-sonoff-nspanel-that-talks-to-openhab-directly/170724)
- [NSPanel Easy kurulum (ilk yükleme seri, sonrası OTA)](https://edwardtfn.github.io/NSPanel-Easy/install.html)
- [Blakadder: NSPanel Tasmota şablonu (kurulum: USB to Serial)](https://templates.blakadder.com/sonoff_NSPanel)
- [Blakadder: Hacking the Sonoff NSPanel](https://blakadder.com/nspanel-hacking/)
- [eWeLink CUBE açık API](https://ewelink.cc/ewelink-cube/introduce-open-api/) · [Özel cihaz API uyumluluğu (forum)](https://forum.ewelink.cc/t/api-compatibility-for-custom-devices/29270)
- [Tasmota Sonoff-DIY OTA (ESP8266)](https://github.com/tasmota/docs/blob/master/docs/Sonoff-DIY.md)
- [Stok TFT/firmware geri dönüş sınırları (masto #4)](https://github.com/masto/NSPanel-Demo-Files/issues/4)

Sonraki adım için **ayrı onayınızı bekliyorum.**
