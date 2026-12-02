# SONOFF NSPanel – İnceleme Raporu (2026-12-02)

Yalnız inceleme yapıldı. NSPanel'e, iHost'a, modeme **hiçbir şey yazılmadı**.
Yapılanlar: ping, port taraması, mDNS dinleme (NSPanel'in kendi duyurusu), iHost cihaz listesini Ev Paneli API'sinden okuma.

## 1. Donanım analizi

| Bulgu | Kaynak |
|---|---|
| IP 192.168.1.134, MAC `7c:87:ce:c8:26:fc` → üretici **Espressif** (ESP32 yongası) | ARP |
| eWeLink cihaz no **10015ceabc**, tür `multifun_switch` (NSPanel'in eWeLink türü) | mDNS `_ewelink._tcp` |
| Açık port yalnız **8081** (eWeLink LAN kontrolü, şifreli: `encrypt=true`) | port taraması |

NSPanel'in bilinen iç yapısı (genel bilgi, cihaz açılmadan doğrulanamaz):
- **ESP32** (4 MB flash) – röleleri, tuşları, sensörü, Wi-Fi'ı yönetir.
- **Ekran:** ayrı bir Nextion uyumlu **TJC** ekran; ESP32 ile seri hatla (UART) konuşur. EU (kare, 480×480) ve US (dikey) modellerde ekran farklı → **modelinizin EU mu US mi olduğu bakılmalı**.
- 2 röle, 2 fiziksel tuş, sıcaklık sensörü (NTC), buzzer.
- "E32-MSW-NX" = ESP32 + Nextion ekranlı çok fonksiyonlu anahtar donanım adı.

## 2. Firmware analizi

- Orijinal **eWeLink firmware** çalışıyor, eWeLink bulutuna bağlı, LAN modu şifreli.
- Ekranın kendi arayüz dosyası (TFT) ile ESP32 firmware'i ayrı ayrıdır.
- Orijinal firmware **özel arayüz yüklemeye izin vermez**; sayfalar yalnız eWeLink uygulamasından (sınırlı cihaz/sahne kutusu) ayarlanır.
- Kablosuz (OTA) yoldan başka firmware yüklenemez; ilk yükleme için cihaz **duvardan söküp açılmalı**, seri kabloyla (USB-TTL, 3,3 V) bağlanmalı.

## 3. iHost bağlantı yöntemi

- iHost listesinde (45 kayıt) adında "NSPanel" geçen cihaz **yok**. Röleleri iHost'ta başka bir adla (ör. 2 kanallı bir anahtar) duruyor olabilir; Ev Paneli API'si model bilgisini vermediği için hangisi olduğu belirlenemedi. iHost web arayüzünden bakılabilir.
- iHost'taki hedef cihazlar çevrimiçi ve kontrol edilebilir:
  - 💡 HOL – aç/kapa
  - 💡 MUTFAK – 2 kanal (1 = Mutfak, 2 = Mutfak Led)
  - 💡 YEMEK ODASI – aç/kapa
  - 🌤 PERDE 1 / PERDE 2 – Aç/Kapat/Durdur, yüzde (0 = açık, 100 = kapalı)
  - 🌈 LED'ler (Tv, Perde, Mutfak, Kapı Üstü, Çocuk Odası) – aç/kapa
- Bunları kontrol için **hazır yol zaten var**: Node-RED'deki `/panel/api/devices` (oku) ve `PUT /panel/api/devices/<seri>` (komut). Tablet, TV ve telefon uygulamaları da bunu kullanıyor.
- Seçenekler:
  - **HTTP (önerilen):** NSPanel → Node-RED `/panel/api/*`. iHost'a hiçbir ek gerekmez.
  - **MQTT:** iHost'ta broker yok; eklemek iHost'a yeni add-on demek (değişiklik).
  - **Orijinal firmware ile:** iHost'un eWeLink Smart Home eklentisi NSPanel'in rölelerini görebilir ama NSPanel ekranı iHost cihazlarını **gösteremez**.

## 4. Özel arayüz imkânı

| Yol | Ne olur | Not |
|---|---|---|
| A. Orijinal kalır | Ekran eWeLink uygulamasından ayarlanır | Risksiz ama SONER SMART HOME tasarımı olmaz |
| B. **Tasmota + Berry + kendi TJC ekran dosyamız** | Tamamen kendi tasarımımız; HTTP ile Node-RED'e bağlanır | Önerilen. Home Assistant gerekmez |
| C. ESPHome + NSPanel Lovelace UI | Hazır güzel arayüz | **Home Assistant ister** → bu evde yok, uygun değil |

B yolunda ekran dosyası **TJC Editor** ile hazırlanır (Nextion Editor dosyası doğrudan çalışmaz). Tasarım: siyah/koyu zemin, turuncu vurgu (TV ile aynı), sayfalar: Ana (saat, hava, oda sıcaklığı), Işıklar (Hol, Mutfak, Yemek Odası), Perdeler, LED'ler.

Korunacaklar (B yolunda):
- **Röleler ve fiziksel tuşlar:** Tasmota'da yerel çalışır; internet/iHost kopsa da tuş röleyi açar-kapatır.
- **Sıcaklık sensörü:** Tasmota okur, ekranda ve Node-RED'de gösterilir.
- **eWeLink bağlantısı:** **korunamaz.** Tasmota'ya geçince NSPanel eWeLink uygulamasından ve eWeLink bulutundan çıkar. Röleler iHost'ta görünmeye devam etsin istenirse Node-RED üzerinden sanal cihaz olarak eklenir (Xiaomi köprüsündeki gibi).
- Orijinal firmware'in **tam yedeği** ilk iş alınır → istenirse geri yüklenebilir.

## 5. Riskler

- ⚠ **230 V:** Cihaz duvardan sökülürken sigorta kapatılmalı. Seri kabloyla bağlarken cihaz şebekeye bağlı **olmamalı**.
- eWeLink uygulamasında NSPanel'e bağlı sahne/otomasyonlar çalışmaz olur (iHost otomasyonları etkilenmez, NSPanel onlarda kullanılmıyorsa).
- Ekran dosyası yanlış modele (EU/US) yüklenirse ekran bozuk görünür; seri hattan düzeltilebilir.
- Yükleme yarıda kesilirse cihaz açılmaz; seri kabloyla yeniden yüklenir (yedek olduğu sürece geri dönüş var).
- Garanti biter.
- Gerekli malzeme: USB-TTL dönüştürücü (3,3 V, ör. CP2102/CH340), 5 ince kablo.

## 6. Önerilen uygulama planı (her adım ayrı onayla)

1. **Hazırlık (değişiklik yok):** NSPanel'in EU/US modeli ve rölelere ne bağlı olduğu öğrenilir; iHost web arayüzünde NSPanel'in hangi adla durduğuna bakılır; eWeLink'te NSPanel'li sahne var mı bakılır.
2. **Tasarım örneği (değişiklik yok):** SONER SMART HOME ekran tasarımı PC'de resim olarak hazırlanır, onaylatılır.
3. **Node-RED hazırlığı:** NSPanel için yeni ayrı sekme (mevcutlara dokunmadan), sade bir `/nspanel/api/*` adresi.
4. **Yedek + yükleme (sizin elinizle):** sigorta kapalı, panel sökülür, seri kabloyla önce orijinal flash yedeği, sonra Tasmota.
5. **Ekran dosyası:** TJC ekranına kendi arayüzümüz Wi-Fi üzerinden yüklenir.
6. **Test:** tuşlar, röleler, sıcaklık, Hol/Mutfak/Yemek Odası/Perde/LED kontrolü.
7. **Geri dönüş yolu:** yedekten orijinal eWeLink firmware'i yüklenir.
