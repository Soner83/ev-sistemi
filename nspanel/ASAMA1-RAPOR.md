# SONER SMART HOME – NSPanel EU · Aşama 1 Raporu (2026-12-02)

**Yapılan:** yalnız okuma. NSPanel'e, iHost'a, Node-RED akışlarına hiçbir komut/yazma gitmedi.
Okunan: `ev-paneli\build-flow.mjs` (kaynak), `GET /panel/api/devices` (canlı liste).
Yeni dosyalar yalnız bu klasörde: `nspanel\`.

Düzeltme: ilk raporda EU ekranı 480×480 yazmıştım; doğrusu **480×320 yatay** (US modeli aynı çözünürlükte dikey).

---

## 1. Mevcut Node-RED API'si (okundu)

| Adres | Ne yapar |
|---|---|
| `GET /panel/api/devices` | iHost Open API `GET /open-api/v2/rest/devices` → sade liste (seri no, ad, tür, çevrimiçi, yetenekler, durum, kanal adları). Token iHost içinde `/data/ev-paneli-token.txt`, dışarı verilmez. Önünde 1,5 sn önbellek var. |
| `PUT /panel/api/devices/:id` | Gövde `{state:{...}}`. Yalnız şu anahtarlara izin: power, toggle, brightness, percentage, motor-control, color-temperature, color-rgb, mode. Seri no biçimi denetlenir, yanlışsa 400. |
| `GET /panel/api/termostat` | Cosa köprüsünden oda/hedef derece, nem. |

Komut örnekleri (NSPanel'in kullanacağı biçim, **gönderilmedi**):
- Aç/kapa: `{"state":{"power":{"powerState":"on"}}}`
- İki kanallı anahtarda tek kanal: `{"state":{"toggle":{"1":{"toggleState":"off"}}}}`
- Perde: `{"state":{"motor-control":{"motorControl":"open|close|stop"}}}`

## 2. Ana ekrandaki cihazların karşılığı

| Ekranda | iHost'taki cihaz | Not |
|---|---|---|
| Oturma odası sıcaklığı | 🌡 ODA SICAKLIĞI (Cosa) – şu an 21,4°, nem %62 | Alternatif: NSPanel'in kendi sensörü (duvar içinde, genelde 1–2° yüksek ölçer) |
| AVİZE 1 / AVİZE 2 | **iHost'ta yok** | NSPanel'in kendi 2 rölesi olduğunu varsayıyorum → **doğrulayın** |
| HOL | 💡 HOL (tek kanal) | |
| MUTFAK | 💡 MUTFAK, kanal 1 | Aynı anahtarın kanal 2'si Mutfak Led |
| YEMEK ODASI | 💡 YEMEK ODASI (tek kanal) | |
| PERDE | 🌤 PERDE 1 + PERDE 2 | İkisi birlikte mi, ayrı mı? → **soru** |
| LED | 6 LED var: TV, Perde (2 tane), Mutfak, Kapı Üstü, Çocuk O. | Hangisi? → **soru** |

## 3. Uyumluluk (ESP32 · Tasmota · Berry · TJC)

| Parça | Durum |
|---|---|
| ESP32 (MAC Espressif `7c:87:ce`, 4 MB flash) | Tasmota'nın ESP32 sürümü çalışır; Tasmota'da hazır **NSPanel şablonu** var (röle, tuş, sensör, ekran, buzzer pinleri tanımlı). |
| Berry | Tasmota ESP32'de yerleşik. Ekranla konuşan NSPanel Berry sürücüleri topluluk tarafından hazır (blakadder / nspanel.be ve Lovelace UI projesinin sürücüsü). Biz kendi sade sürücümüzü yazarız; ikisini karıştırmamak gerekir. |
| TJC ekran (480×320) | Nextion uyumlu ama **TJC**: dosya **TJC'nin USART HMI editörüyle** hazırlanır. Tasmota'dan Wi-Fi ile `FlashNextion <adres>` komutuyla yüklenir (Node-RED'den dosya sunulur). |
| Home Assistant | **Gerekmez** (Lovelace UI HA ister, biz kullanmıyoruz). |
| Türkçe harfler | TJC yazı tipleri editörde üretilir; ğ ü ş ı ö ç İ dahil karakter kümesiyle üretilmeli. |
| Neon görünüm | TJC'de gölge/parıltı efekti yok → parlayan çerçeveler önceden çizilmiş resim olarak konur (açık/kapalı iki resim). |

## 4. Entegrasyon planı (ayrı, mevcutlara dokunmadan)

```
NSPanel (Tasmota + Berry)  ──HTTP──▶  Node-RED yeni sekme "NSPanel"  ──HTTP──▶  mevcut /panel/api/*  ──▶  iHost
      ▲ dokunuş/röle                         /nspanel/api/durum
      └──────────── 2 sn'de bir sorar ────── /nspanel/api/komut
```

- **Yeni sekme** (`nspanel\` kaynak, ayrı id). Mevcut akış ve API'lere dokunmaz; onları yalnız **çağırır**.
- `GET /nspanel/api/durum` → NSPanel'e küçük JSON: 7 kutunun durumu + sıcaklık/nem + kombi hedef.
- `POST /nspanel/api/komut {kutu, islem}` → yalnız izin listesindeki cihazlar (HOL, MUTFAK k1, YEMEK ODASI, PERDE, LED). Alarm/kamera/kombi modu bu listeye girmez.
- Saat/tarih NSPanel'de kendi NTP saatinden (Türkiye, 24 saat) → ağ kopsa da saat çalışır.
- MQTT gerekmez → iHost'a yeni eklenti kurulmaz.

## 5. İki rölenin ayrı kanal olarak korunması

- Tasmota'da Röle 1 = AVİZE 1, Röle 2 = AVİZE 2; **sol tuş → Röle 1, sağ tuş → Röle 2** (varsayılan bağ korunur).
- Tuşlar ve röleler **tamamen yerel**: Wi-Fi, iHost, Node-RED kopsa da çalışır.
- Elektrik gidip gelince röle son durumda kalır (Tasmota `PowerOnState` ayarı; eWeLink'teki davranışla aynı yapılabilir).
- Ekrandaki AVİZE kutuları röleleri doğrudan NSPanel içinde açar (ağa gitmez, anında).
- İsteğe bağlı (ayrı onay, iHost'a ekleme demek): iki röle iHost'a sanal cihaz olarak eklenir (Xiaomi köprüsündeki yöntem) → Cast'ta ve otomasyonlarda kullanılabilir.

## 6. Orijinal firmware yedeği

1. Sigorta kapalı, panel sökülür; ESP32 seri pinlerine USB-TTL (3,3 V) bağlanır, GPIO0 toprağa → yükleme modu. Panel **şebekeye bağlı olmaz**, güç USB-TTL'den.
2. `esptool read_flash 0x0 0x400000 nspanel-orijinal.bin` (4 MB tam döküm) — **iki kez** okunur, iki dosyanın özeti (SHA-256) aynı olmalı.
3. Geri dönüş: `esptool write_flash 0x0 nspanel-orijinal.bin`.
4. ⚠ **Ekranın (TJC) orijinal arayüz dosyası bu yedeğin içinde değil**; ekranın kendi belleğinde duruyor ve geri okunamıyor. Orijinal eWeLink yazılımına dönülürse ekranın kendini düzeltip düzeltmediği **doğrulanmadı**. Bu yüzden yükleme öncesi orijinal TJC dosyasının bulunması ya da bu riskin kabul edilmesi gerekir.

## 7. Riskler (özet)

- 230 V: sökme/takma sigorta kapalıyken.
- Tasmota'ya geçince NSPanel eWeLink'ten çıkar; eWeLink'te NSPanel'li sahne varsa çalışmaz.
- Ekran dosyası yüklemesi yarıda kalırsa ekran boş kalır; yeniden yüklenir (Wi-Fi ya da seri hattan).
- Orijinal ekran dosyası geri getirilemeyebilir (madde 6/4).
- Garanti biter.

## 8. Tasarım planı (480×320)

Taslak: `nspanel\tasarim\ana-ekran.svg`.

- **Üst şerit (0–48 px):** solda "SONER SMART HOME" (mavi→mor), sağda saat 24 saat + tarih (Türkçe gün/ay).
- **Sol kart (132×248):** Oturma Odası sıcaklık, nem, kombi hedef.
- **Sağ ızgara 4×2 (kutu 74×118):** AVİZE 1, AVİZE 2, HOL, MUTFAK / YEMEK ODASI, PERDE, LED, HEPSİNİ KAPAT.
- **Renkler:** zemin siyah `#05060d`, kutu `#11132a`, neon mavi `#00d4ff`, mor `#a64dff`. Açık ışık = parlayan çerçeve + dolu simge dairesi.
- **Dokunuş:** kutuya dokun = aç/kapa; PERDE'ye dokun = alt sayfa (Aç / Durdur / Kapat); uzun bas = ayrıntı.
- **Ek sayfalar (sonraki aşama):** Perde sayfası, ekran koruyucu (gece saat + derece, karartılmış).

## 9. Onayınızı bekleyen sorular

1. AVİZE 1 / AVİZE 2 = NSPanel'in kendi iki rölesi mi?
2. PERDE kutusu iki perdeyi birlikte mi kontrol etsin?
3. LED kutusu hangi LED (ya da LED'ler)?
4. Sıcaklık: Cosa'nınki mi, NSPanel'in kendi sensörü mü?
5. Orijinal ekran dosyası geri getirilemeyebilir; bu risk kabul mü?

Sonraki adım (onayla): Aşama 2 – Node-RED'de **yeni ve ayrı** "NSPanel" sekmesi + tasarımın TJC dosyası. Firmware yüklemesi en son ve ayrı onayla.
