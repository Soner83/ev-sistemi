# Xiaomi Güvenlik Sistemi – İnceleme ve Çözüm Planı (22.11.2026)

**Bu aşamada hiçbir ayar değiştirilmedi.** Yalnızca okuma yapıldı.

## 0. Yapılan inceleme
- Ağda miIO (Xiaomi yerel protokolü) keşif sorgusu gönderildi (salt okunur). Yanıt veren Xiaomi cihazları:
  .100, .101, .107, .127 (kapı kamerası), .133. Hub büyük ihtimalle **.107 veya .133**. Model, token olmadan okunamıyor.
- Mi Home ayarları buluttadır, bilgisayardan okunamaz/yedeklenemez. Alarm ayarlarını sen telefondan kontrol edeceksin (aşağıdaki liste).
- Not: Yazdığın model **DGNWH05LM** büyük ihtimalle **DGNWG05LM** (Mi Smart Home Hub / "Gateway 2" Avrupa sürümü, Zigbee 1.2). Hub'ın altındaki etiketten doğrula.

---

## PROJE 1 – Alarm kuruluyken hareket sensörü siren çaldırmıyor

### Önemli tespit
Alarm kurulu değilken pencere açılınca çalan ses **güvenlik alarmı değildir**. Bu büyük ihtimalle Mi Home'daki ayrı bir **otomasyon** ("Pencere açılırsa → Hub alarm/zil sesi çal"). Yani hoparlör sağlam, ama bu **güvenlik modunun siren ayarının çalıştığını kanıtlamaz**.

### Olası nedenler (olasılık sırasıyla)
1. **Kurulum gecikmesi (arming delay):** Alarmı kurduktan sonra sensörler belirli bir süre (genelde 15 sn – 1 dk) dikkate alınmaz. Bu süre içinde geçersen siren çalmaz.
2. **Hareket sensörünün "bekleme" süresi:** Xiaomi hareket sensörü hareket gördükten sonra ~1-2 dakika **yeni hareket bildirmez** (pil tasarrufu). Alarmı kurup hemen önünden geçersen sensör hâlâ "hareket var" durumundadır → alarm için **yeni tetik oluşmaz**. Bildirim ise ışık otomasyonundan ya da eski olaydan gelebilir.
3. **Alarm sesi ayarları:** Güvenlik ayarında "Alarm ses seviyesi" 0/kısık, "Alarm süresi" çok kısa ya da "Alarm zil sesi" boş olabilir. Bunlar hub'ın genel ses seviyesinden **ayrıdır**.
4. **Alarm gecikmesi (alarm delay):** Sensör tetiklenince siren için bekleme süresi var; bu sürede alarmı kapatırsan ya da süre uzunsa siren gecikir. Bildirim ise hemen gelir — tam senin gördüğün tablo.
5. **Mod farkı:** Yeni Mi Home sürümlerinde "Evde / Dışarıda / Uyku" modları ayrı tetik listesi tutar. Hareket sensörü kurduğun modun listesinde olmayabilir; bildirim başka yerden gelir.
6. **Bildirimin kaynağı:** Gelen bildirim güvenlik alarmından değil, hareket sensörünün kendi "hareket algılandı" bildiriminden olabilir.

### Senin kontrol etmen gerekenler (Mi Home → Hub → Ayarlar → Güvenlik/Alarm)
| Ayar | Kontrol |
|---|---|
| Kurulum gecikmesi (Arming delay) | Süresi ne? Test ederken bu süre kadar bekle. |
| Alarm gecikmesi (Alarm delay) | 0 veya kısa olsun. |
| Alarm ses seviyesi | Yüksek olsun (genel sesten ayrı). |
| Alarm süresi | En az 1 dk. |
| Alarm zil sesi | Seçili olsun, "Önizle" ile dinle. |
| Tetikleyen cihazlar | Hareket sensörü, **kurduğun modun** listesinde mi? |
| Bildirim ayarı | Bildirim güvenlikten mi, sensörden mi geliyor? |

### Doğru test yöntemi
1. Hareket sensörünün önünden **en az 3 dakika** geçme.
2. Alarmı kur, kurulum gecikmesi kadar bekle (+10 sn).
3. Sensörün önünden geç. Siren alarm gecikmesi sonunda çalmalı.
4. Kapı/pencere için aynı testi yap.

### Çakışma önleme
- Işık otomasyonu ayrı kalsın; güvenlik alarmı otomasyonlardan bağımsız çalışır, çakışma yapmaz.
- **Pencere → siren otomasyonu** varsa, ona "yalnızca alarm kurulu değilken" koşulu koymak ya da kapatmak isteyebilirsin; yoksa alarm kurulu değilken boşuna öter. Bu, otomasyon değişikliği → senin onayınla.

### Risk
Bu adımların hepsi Mi Home içinde ayar okuma/değiştirmedir. Sıfırlama, sensör silme ve yeniden eşleştirme **gerekmiyor**. Risk: düşük.

---

## PROJE 2 – Xiaomi setini iHost ile birlikte kullanma

### Kısa cevaplar
| Soru | Cevap |
|---|---|
| 1. Mi Control Hub iHost'a eklenebilir mi? | **Hayır.** Kapalı Xiaomi protokolü (miIO/bulut). Matter desteği de yok. iHost'un Matter özelliği sadece **dışarı** cihaz verir, içeri Matter hub almaz. |
| 2. Hareket sensörü doğrudan iHost'a? | **Teknik olarak eşleşebilir** ama Xiaomi sensörleri standart dışı Zigbee kullanır; iHost resmî listesinde kesin onay bulamadım. Kopma ve eksik veri (pil, sinyal) raporları var. |
| 3. Kapı/pencere sensörü doğrudan? | Aynı durum. Bir kullanıcı MCCGQ11LM'in iHost'ta çalıştığını ama pil/sinyal göstermediğini yazmış. |
| 4. Model bazında uyumluluk | Model numaraları gerekli (sensör altında: ör. RTCGQ01LM/RTCGQ11LM, MCCGQ01LM/MCCGQ11LM). Hiçbiri için resmî iHost onayı yok. |
| 5. eWeLink CUBE eklentileriyle entegrasyon | **Mümkün:** Node-RED (zaten kurulu) ile Xiaomi verisini okuyup iHost'a **sanal (üçüncü taraf) cihaz** olarak eklemek. |
| 6. Durum iHost'tan izlenebilir mi? | Node-RED köprüsüyle **evet** (açık/kapalı, hareket). |
| 7. iHost'ta yeni otomasyon? | Köprüyle **evet**; sanal sensörler iHost otomasyonlarında tetik olabilir. |
| 8. Birlikte çalışma | Evet, köprü yöntemiyle. Bir Zigbee sensör **aynı anda iki hub'a bağlanamaz** — doğrudan iHost'a almak Xiaomi'den koparmak demek. |

### Seçenekler
**A) Node-RED köprüsü – ÖNERİLEN (Xiaomi sistemi aynen kalır)**
- Node-RED, Xiaomi bulutundan (veya yerel miIO ile hub'dan) sensör durumlarını okur.
- iHost Open API ile iHost'ta "Xiaomi Kapı", "Xiaomi Hareket" gibi sanal sensörler oluşturur.
- Artı: hiçbir sensör yerinden oynamaz, alarm Xiaomi'de çalışmaya devam eder.
- Eksi: bulut kullanılırsa 1-5 sn gecikme; Mi Home girişi gerekir (**şifreyi sen girersin**). Gateway 2 EU'nun yerel protokolü sınırlı, büyük ihtimalle bulut gerekecek.
- Risk: düşük. Sadece Node-RED'e yeni bir akış eklenir; mevcut panel akışı yedeklenir. Geri dönüş: akışı silmek.

**B) Homebridge eklentisi** – Homebridge yapılandırmasına dokunmak gerekir. Kuralların gereği **önermiyorum.**

**C) Bir sensörü Xiaomi'den çıkarıp doğrudan iHost'a eşlemek (deneme)**
- Sadece **bir yedek/önemsiz** sensörle denenir. O sensör Xiaomi alarmından çıkar.
- Artı: bulut yok, hızlı, yerel.
- Eksi: kopma riski, eksik veri, geri dönmek için Mi Home'a yeniden eşleme gerekir. Sen "yeniden eşleme yapma" dediğin için **şimdilik önermiyorum.**

**D) Uzun vadede:** Matter destekli yeni Xiaomi/Aqara hub (ör. Aqara M2/M3) — ama iHost Matter cihazı içeri almadığı için bu bile iHost'a doğrudan bağlamaz. Gerekirse iHost'a resmî desteklenen SONOFF sensörler (SNZB-03P hareket, SNZB-04P kapı) eklemek en sorunsuz yol.

### Riskler (özet)
| İşlem | Risk |
|---|---|
| Mi Home alarm ayarlarını düzeltmek | Düşük |
| Pencere→siren otomasyonuna koşul eklemek | Düşük (geri alınır) |
| Node-RED köprüsü kurmak | Düşük; iHost'a sanal cihaz ekler, mevcut cihazlara dokunmaz |
| Sensörü iHost'a taşımak | Orta/Yüksek; Xiaomi alarmından çıkar |
| Homebridge'e eklenti | Kurallara aykırı, yapılmayacak |

## Senden gerekenler
1. Hub'ın ve sensörlerin altındaki **model numaraları** (fotoğraf olur).
2. Mi Home güvenlik ayarlarında yukarıdaki tablonun değerleri (ekran görüntüsü olur).
3. Onay: Proje 2 için **A (Node-RED köprüsü)** ile devam edilsin mi?
   Uygulamadan önce iHost yedeği + Node-RED akış yedeği alınacak.

---

## PROJE 2 – Node-RED köprü planı (22.11.2026)

### Mevcut durum (salt okunur kontrol)
- Node-RED 4.1.11 çalışıyor, sadece standart düğümler var. Köprü **ek paket kurmadan** yazılabilir (RAM yükü az).
- iHost Open API'de üçüncü taraf cihaz ekleme var: `POST /open-api/V2/rest/thirdparty/event`
  - Ekleme: `DiscoveryRequest` → kapı/pencere için `contactSensor` (`contact`), hareket için `motionSensor` (`motion`), pil için `battery`.
  - Durum bildirme: `DeviceStatesChangeReport`, çevrimiçi/dışı: `DeviceOnlineChangeReport`.
  - Silme: `DELETE /open-api/V2/rest/devices/{serial}` (gerçek cihazda doğrulanacak).
  - iHost her cihaz için bir "service_address" ister → Node-RED'de küçük bir uç (`/xiaomi/service`) cevap verir.

### Asıl belirsizlik: Xiaomi verisini nereden okuyacağız?
| Yöntem | Durum |
|---|---|
| Hub'dan yerel (miIO) | Gateway 2 EU (mieu01) alt cihaz listesini yerelden **vermiyor**; bazı kullanıcılarda sensör okuma da hata veriyor. Denenmeli, garanti yok. Hub token'ı gerekir. |
| Xiaomi bulutu | Sensör olay geçmişi buluttan okunabilir (Mi Home'un kendisi böyle gösterir). Birkaç saniyede bir sorgu gerekir → 3-10 sn gecikme. |

Bu yüzden önce **fizibilite testi**, sonra kurulum.

### Aşamalar
**Aşama 0 – Fizibilite (iHost'a hiçbir şey eklenmez)**
1. Senin girişinle Xiaomi bulutundan cihaz listesi alınır: hub token'ı, sensörlerin kimlikleri (sid) ve modelleri. Şifreyi **sen** yazarsın; ben görmem/yazmam.
2. Bilgisayardan hub'a yerel okuma denenir (salt okunur).
3. Olmazsa buluttan olay geçmişi okuma denenir.
4. Sonuç: hangi yöntem, kaç saniye gecikme. Başarısızsa proje burada durur, hiçbir şey değişmemiş olur.

**Aşama 1 – Node-RED akışı**
- Yedek: Node-RED akışlarının tamamı `ev-paneli\yedek\` klasörüne indirilir.
- Yeni akış **ayrı sekme** olarak eklenir (`POST /flow`). Ev Paneli akışına dokunulmaz.
- Geri dönüş: `DELETE /flow/<id>` → tek komut.

**Aşama 2 – iHost'a sanal sensörler**
- Önce iHost yedeği alınır (iHost API birkaç dk donabilir).
- **Tek bir sensörle** başlanır (ör. bir pencere). Test edilir, sonra diğerleri.
- Sadece durum değişince bildirim gönderilir (iHost belgesi: tekrar eden bildirim sahte sahne tetikleyebilir).
- iHost Cast / eWeLink CAST'a otomatik eklenmez; istersen sonra sen eklersin.

**Aşama 3 – Test**
- Pencereyi aç/kapat, hareket et → iHost'ta görünme süresi ölçülür.
- Xiaomi alarmı ve ışık otomasyonu aynen çalışıyor mu kontrol edilir.

**Aşama 4 – iHost otomasyonları** (istersen; her biri ayrı onayla).

### Riskler
| Risk | Önlem |
|---|---|
| Xiaomi hesabına yeni cihazdan giriş → güvenlik e-postası/doğrulama kodu | Kodu sen girersin. |
| Sık bulut sorgusu → Xiaomi geçici engel | Sorgu aralığı ≥5 sn, hata olursa yavaşlar. |
| Hareket bilgisi gecikmeli (bulutta) | iHost'ta **güvenlik için değil**, bilgi/konfor otomasyonu için kullan. Alarm Xiaomi'de kalır. |
| iHost RAM | Akış küçük; Node-RED 128 MB sınırında. |
| Mevcut sistem | Xiaomi sensörleri yerinden oynamaz; Homebridge, go2rtc, kameralar, IP'ler, CAST'lar değişmez. |

---

## Aşama 0 sonucu – Fizibilite BAŞARILI (22.11.2026)
Betikler: `xiaomi-kopru\fizibilite.mjs`, `xiaomi-kopru\canli-test.mjs` (salt okunur). Gizli oturum/token: `xiaomi-kopru\gizli\` (paylaşma!).

- Hesap sunucusu: **Singapur (sg)**. Giriş e-posta koduyla (2FA) yapıldı.
- Hub: **Mi Control Hub, lumi.gateway.mieu01, fw 3.5.9_004, IP 192.168.1.107**.
- Hub'a bağlı: Oturma Odası Penceresi, Yemek Odası Penceresi (lumi.sensor_magnet.v2), Merdiven Sensör, Üst Kat Sensör (lumi.sensor_motion.v2), Kumanda (lumi.sensor_switch.v2).
- **Yerel (miIO):** hub token ile cevap veriyor, ama alt cihaz okuma komutları zaman aşımına uğruyor → yerel yol yok.
- **Bulut:** `/user/get_user_device_data` (type `prop`, key `device_log`) olayları veriyor: `event.open`, `event.close`, `event.motion`; ayrıca `no_motion`.
- **Canlı ölçüm:** pencere aç/kapa ve hareket iHost'a taşınabilecek şekilde **1-4 sn gecikmeyle** okundu (3 sn sorgu aralığıyla).
- Not: Oturma Odası Penceresi 30 gün boyunca kayıt göndermemiş ama testte çalıştı (pencere açılmamış olabilir).
- Not: Merdiven Sensörü testte görünmedi (hareket sonrası bekleme süresi olabilir).

Sonuç: Node-RED köprüsü bulut sorgusuyla uygulanabilir. Oturum süresi dolunca (haftalar) yeniden giriş + e-posta kodu gerekebilir.

---

## Aşama 1-2 – Köprü kuruldu, tek sensörle test BAŞARILI (22.11.2026)
- Yedek: `ev-paneli\yedek\nodered-flows-kopru-oncesi-20261122-1133.json`, `ev-paneli\yedek\ihost-cihazlar-kopru-oncesi-20261122.json` (31 cihaz). iHost tam yedeği alınamadı (iHost web arayüzü şifre istiyor).
- Node-RED: yeni sekme **"Xiaomi Köprüsü"**, kimlik `e1f424c481c90ca1`. Kaynak: `xiaomi-kopru\build-flow.mjs` → `kopru-flow.json`. Güncelleme: `PUT http://192.168.1.112:1880/flow/e1f424c481c90ca1`.
  - 3 sn'de bir Xiaomi bulutunu sorgular, sadece değişince iHost'a bildirir.
  - `GET /xiaomi/durum` durum (gizli bilgi yok), `POST /xiaomi/service` iHost servis adresi, `POST /xiaomi/api/oturum` Xiaomi oturumu yükleme.
  - Xiaomi oturumu Node-RED'de `/data/xiaomi-kopru/oturum.json`, durum `/data/xiaomi-kopru/durum.json`. iHost token'ı Ev Paneli'ninki (`/data/ev-paneli-token.txt`).
- iHost: sanal **"Xiaomi Yemek Odası Penceresi"** (contactSensor), serial `4b4af3ca-e5ce-440a-82b4-28a787f53d7c`. Cihaz sayısı 31 → 32.
- iHost olay başlığı `version: "2"` olmalı ("1" reddediliyor).
- Test: açık → `contact=true`, kapalı → `contact=false`; iHost'a yansıma ~2 sn.

### 4 sensörün tamamı eklendi (22.11.2026, 11:47)
| iHost cihazı | Tür | serial |
|---|---|---|
| 🌙 Xiaomi Yemek Odası Penceresi | contactSensor | 4b4af3ca-e5ce-440a-82b4-28a787f53d7c |
| Xiaomi Oturma Odası Penceresi | contactSensor | 8f35277b-cd3f-48b6-8747-021475d7761f |
| Xiaomi Merdiven Hareket | motionSensor | 71ab3393-5567-4e9f-b451-24a61e9f1bc4 |
| Xiaomi Üst Kat Hareket | motionSensor | 96fa57ce-e937-4f50-be53-4743b8302002 |

- iHost cihaz sayısı 31 → 35. Kumanda (lumi.sensor_switch.v2) eklenmedi.
- Hareket: Xiaomi sadece "hareket var" gönderir; köprü 120 sn yeni hareket yoksa iHost'a "hareket yok" bildirir.
- Test: tüm açma/kapama ve hareketler iHost'a yansıdı. Önceki akış yedeği: `ev-paneli\yedek\xiaomi-kopru-flow-1sensor-*.json`.

### Kumanda + Hub eklendi (22.11.2026, 12:05)
| iHost cihazı | Tür | serial |
|---|---|---|
| Xiaomi Kumanda | button (press: singlePress/doublePress/longPress) | d2c7c3b7-42ef-40d0-8c04-3008b31d0a28 |
| Xiaomi Hub Işık Seviyesi | sensor (illumination, lux) | (durum.json `hub:illum`) |
| Xiaomi Alarm Kurulu | sensor (detect: true = alarm kurulu/kuruluyor) | c8a80003-7c2f-439e-b41c-145a6b184f07 |

- Hub, salt okunur `get_prop [illumination, rgb, arming]` ile ~12 sn'de bir okunur. Işık %20 / 20 lux değişince bildirilir.
- iHost "illumination" yeteneği `settings.illuminationRange` istiyor.
- Test: kumanda tek/çift/uzun ~1 sn; alarm kur → 12:11:37 true, kapat → 12:12:05 false.
- iHost cihaz sayısı 38.
- **Derece (miaomiaoce.sensor_ht.t2) eklenemedi:** Bluetooth cihaz, Xiaomi'de çevrimdışı, 7 günde bulutta veri yok. Mi Control Hub'da Bluetooth yok; Bluetooth ağ geçidi gerekir.

### Proje 1 için hub'dan okunan ayarlar (22.11.2026, salt okunur)
- `get_arming_time` = 600. **DÜZELTME:** Testte alarm kurulunca hub 1 sn içinde doğrudan `on` oldu (`oning` beklemesi görülmedi). Yani bu değer Mi Home'dan kurulan alarmda 10 dk gecikme olarak **uygulanmıyor**; asıl neden bu değil.
- `get_alarming_volume` = **10** (kısık), `get_gateway_volume` = 11, `get_doorbell_volume` = 29.
- Öneri (Mi Home'dan kullanıcı yapar): kurulum gecikmesi 15-30 sn, alarm sesi yüksek.

### Kullanıcı ayarları değiştirdi, siren yine çalmadı (12:18) – bulut kayıtları
- Yeni değerler: `get_arming_time` 30, `get_alarming_volume` 100, alarm süresi (`alarm_time_len`) 30.
- Kumanda otomasyonu var: **uzun basma → alarm kur**, **çift basma → alarm kapat**.
- Test kaydı: 12:17:50 kuruluyor (oning) → **12:17:53 Üst Kat hareket (kurulum sırasında, sayılmaz)** → 12:18:05 kurulu (on) → 12:18:34 kapatıldı. **Kurulu olduğu 29 sn içinde hiçbir sensörden yeni olay gelmedi**, hub'da alarm tetiklenmesi kaydı yok.
- Önceki test (12:16:52 hareket → 12:17:01 kurulu → 12:17:39 kapalı) aynı.
- **Neden:** Xiaomi hareket sensörü hareket algıladıktan sonra ~60 sn (bazen 2 dk) yeni hareket **bildirmez**. Alarm kurarken sensörün önünden geçildiği için sensör bekleme süresindeydi; alarm kuruluyken yeni olay gelmedi → siren yok. Siren/hub sorunu değil, test yöntemi.
- Doğru test: alarmı kur, sensörlerden uzak **2-3 dk** bekle, sonra önünden geç. Ya da kurulu iken bir pencere aç (kapı/pencere sensöründe bekleme yok).

### Doğru test de başarısız (12:27) – asıl bulgu
- 12:21:54 alarm **on** → 12:26:25 Üst Kat Sensör `event.motion` (4,5 dk sonra, sensör hazırdı) → **hub alarm tetiklemedi** → 12:27:11 kapatıldı. Bekleme süresi açıklaması bu testte geçersiz.
- Bulutta alarm kuralları (st_id 22, `lm_scene_alarm`, hub'da yerel çalışır) **doğru görünüyor**: 2 pencere "açıldı" + 2 hareket sensörü "hareket" **VE** hub `arming = on` → eylem `lumi.gateway.mieu01.alarm`. Sensör kimlikleri güncel cihazlarla aynı; kurallar etkin (enable=1). Bildirim (push) kapalı.
- Işık kuralı "Biri geçti, gece lambası aydınlatıldı" (Merdiven VEYA Üst Kat hareket → gece lambası) ayrı ve çalışıyor.
- Hub yerel bağ listesi (`get_lumi_bind` alarm/linkage/scene) yalnızca 1 kayıt (id 1111) gösteriyor → alarm kurallarının **hub'a eşitlenmemiş** olması güçlü olasılık (kanıtlanmadı).
- **12:36 – ÇÖZÜLDÜ (hareket):** kullanıcı ayarları yeniden kaydettikten sonra alarm kuruluyken hareket alarmı tetikledi: 12:36:18 Merdiven ve 12:37:34 Üst Kat → hub `event.arming_motion_motion`, `arming = alarming`. Pencere ile tetikleme bu kayıtlarda görünmedi (pencere açma olayı yok), ayrıca test edilmeli.
- Köprü düzeltmesi: "Xiaomi Alarm Kurulu" artık `on`, `oning` ve `alarming` durumlarında açık görünür.
- (Eski) Sonraki adım: (1) alarm kuruluyken pencere aç → siren yoksa hub hiçbir alarm kuralını çalıştırmıyor demektir. (2) Mi Home → Güvenlik → tetikleyen cihazlarda bir sensörü kapat/aç ve kaydet (kuralları yeniden yazar; eşleştirme/silme değil). (3) Hub yazılım güncellemesini kontrol et (fw 3.5.9_004).

### iHost'tan alarm kurma (22.11.2026, 12:44)
- Yeni iHost cihazı **"Xiaomi Alarm"** (switch, power), serial `2f11983a-e1fc-464f-872c-5df9aca213a2`. Açık = alarm kur, kapalı = alarm kapat.
- iHost komutu `POST /xiaomi/service` (UpdateDeviceStates) → köprü Xiaomi bulutuna `set_arming on/off` gönderir → `UpdateDeviceStatesResponse`.
- Servis adresi yalnızca iHost'un kendisinden (127.0.0.1 / 192.168.1.112) gelen isteği kabul eder; PC'den deneme 403 ile reddedildi.
- Hub alarm durumu değişince (Mi Home/kumanda) anahtar ~12 sn içinde güncellenir.
- Test: iHost'tan kur → 12:44:12 hub `oning`; kapat → 12:44:21 `off`. iHost cihaz sayısı 39.

### Geri alma
1. `DELETE http://192.168.1.112:1880/flow/e1f424c481c90ca1`
2. iHost'tan "Xiaomi" sanal cihazların hepsini (8 adet) sil (uygulamadan veya `DELETE /open-api/v2/rest/devices/<serial>`).

### Xiaomi oturumu süresi dolarsa
Node-RED düğümü kırmızı "Xiaomi girişi gerekli" gösterir. `node xiaomi-kopru\fizibilite.mjs` ile yeniden giriş yapılır, sonra `gizli\oturum.json` `/xiaomi/api/oturum`'a yüklenir.

## Kaynaklar
- https://cube.ewelink.cc/llms-full.txt (iHost Open API v2, üçüncü taraf cihazlar)
- https://www.home-assistant.io/components/xiaomi_miio/ (mieu01 alt cihaz sınırı)
- https://python-miio.readthedocs.io/en/latest/_modules/miio/integrations/lumi/gateway/devices/subdevice.html
- https://github.imc.re/rytilahti/python-miio/issues/728
- https://flows.nodered.org/node/node-red-contrib-xmihome
- https://manuals.plus/asin/B07KXN6S74 (DGNWG05LM kılavuz özeti)
- https://www.mi.com/global/support/faq/details/KA-07563/ (Mi Motion Sensor SSS)
- https://forum.ewelink.cc/t/discussion-about-zigbee2cube-and-non-zigbee-3-0-devices-compatibility/17848?page=10
- https://forum.ewelink.cc/t/ihost-and-aquara-xiaomi-wxkg11lm-supported/17034/2
- https://ewelink.cc/ewelink-cube/supported-device/zigbee/
- https://ewelink.cc/ewelink-cube/matter-bridge/
- https://forum.ewelink.cc/t/ihost-can-bridge-wi-fi-devices-to-matter-controllers-too/28873
