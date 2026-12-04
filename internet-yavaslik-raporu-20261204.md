# İnternet yavaşlık incelemesi — 04.12.2026

Sadece inceleme yapıldı, hiçbir ayar değişmedi.

## 1. Hız testi (önce)
| Ölçüm | Sonuç |
|---|---|
| İndirme | 65–83 Mbps (Cloudflare, 50 MB × 2) |
| Yükleme | 25–28 Mbps (15 MB × 2) |
| Ping modem | 1 ms |
| Ping Türk Telekom DNS | 5 ms |
| Ping Google 8.8.8.8 | 15 ms |
| Ping Cloudflare 1.1.1.1 | 49 ms (yurt dışından dolaşıyor) |
| Kayıp paket | %0 |

Bilgisayar: 5 GHz, kanal 100, sinyal %100, bağlantı hızı 780 Mbps.

## 2. İnternet kullanan uygulamalar (15 sn ölçüm)
Toplam trafik çok az: 66 KB indi, 28 KB gitti. Arka planda veri yiyen uygulama yok.
Sıra (en çok ağ/IO): Windows Defender (MsMpEng), Windows servisleri (svchost), Office Click-to-Run, PowerShell (ölçümün kendisi), Claude, Chrome.
Açık bağlantı: Chrome 28, Claude 17, svchost 1, Windows Arama 1.

## 3. Wi-Fi kanalları
- 2.4 GHz kanal 11'de **4 ağ**: TP5158_2.4GHz (modem), gizli ağ (Huawei yönlendirici), Alt Kat 5Ghz_2G ve Alt_Kat_Hol (Alt Kat cihazı) — üçü evin kendi ağı, birbirleriyle yarışıyor.
- Komşular: kanal 1 (zayıf %14), 3 (Vodafone %50), 4 (%10), 8 (Superonline %40).
- 5 GHz modem kanal 100: aynı kanalda başka ağ yok; 104/108'de çok zayıf (%4–9) komşular. Huawei 5 GHz kanal 36.
- Öneri: 2.4 GHz modem → **kanal 1**, Huawei 2.4 GHz → **kanal 6**, Alt Kat 11'de kalır (dokunulmaz). 5 GHz: 100 iyi; DFS (radar) kopması olursa 149.

## 4. Ağdaki cihazlar
Modem listesinde 46 kayıt. Şu an cevap veren: modem, iHost .112, Huawei .113, TV .107, Nest .119/.149, PC .121, süpürgeler .100/.151, Alt Kat Wifi .101, telefonlar/tabletler .102 .105 .106 .109 .110, Mi Kontrol Merkezi .145, bilinmeyen .111.

Tanımadığın olabilecekler:
| IP | MAC | Not |
|---|---|---|
| .111 | 5E:8C:B2:98:C6:40 | Ad yok, rastgele (özel) MAC, şu an bağlı. Önceden de "bilinmeyen" görülmüştü. Büyük ihtimalle evden bir telefon. |
| .115 | 60:35:73:F8:BD:D1 | "Unknown", Android, şu an bağlı değil. |
| .141 | D0:27:02:6F:B8:FE | "Unknown", şu an bağlı değil; MAC'i Sonoff/iHost ailesine benziyor (tahmin). |
| .142 | E8:68:E7:43:14:63 | "ESP_431463" akıllı cihaz çipi; Mutfak Led ile aynı seri (tahmin: akıllı priz/LED). |
| .108 | 50:8A:06:57:AB:72 | "wlan0"; büyük ihtimalle Smart Life cihazı (Lambader). |

## 5. DNS
PC DNS = modem (192.168.1.1). Ortanca cevap süreleri: modem 9 ms, Türk Telekom 19 ms, Google 35 ms, Cloudflare 75 ms, Quad9 80 ms.
Sonuç: Daha hızlı bir DNS **işe yaramaz**, şu anki en hızlısı.

## Genel sonuç
Bilgisayar ve 5 GHz Wi-Fi sağlam, arka planda veri yiyen yok, DNS en iyisi. Son 48 saatte bağlantı izleme internet kopması kaydetmedi.
Yavaşlığın muhtemel sebepleri: (a) abonelik hızı (~100 Mbps paket ise sonuç normal), (b) 2.4 GHz'teki cihazlar için kanal 11 kalabalığı, (c) aynı anda başka cihazların (TV, telefonlar) bant kullanması.

## Değişiklik (kullanıcı onayıyla, 04.12.2026 ~19:00)
- Modem 2.4 GHz kanal **11 → 1** (otomatik kanal kapalı kaldı). Yedek: `ev-paneli\yedek\modem-wifi-kanal-oncesi-20261204.txt`. Geri alma: modem arayüzünde 2.4 GHz kanalını 11 yap.
- Alt_Kat_Hol ağı modemi takip edip o da kanal 1'e geçti.
- Huawei 2.4 GHz kanalı **değiştirilemedi**: yönetim sayfası ağdan kapalı, yalnız telefondaki AI Life uygulamasından. Şu an 11'de (Alt Kat 5Ghz_2G ve bir komşu ile).

## Hız testi önce / sonra (bilgisayar, 5 GHz)
| | Önce | Sonra |
|---|---|---|
| İndirme | 65–83 Mbps (ort. 74) | 47–95 Mbps (5 ölçüm, ort. 71) |
| Yükleme | 25–28 Mbps | 22–27 Mbps |
| Ping modem | 1 ms | 2 ms |
| Ping Türk Telekom | 5 ms | 5 ms |
| Ping 1.1.1.1 | 49 ms | 50 ms |
Bilgisayar 5 GHz'te olduğu için kanal değişikliği onun hızını değiştirmedi (fark ölçüm dalgalanması). Kazanç 2.4 GHz'teki cihazlarda (kameralar, akıllı cihazlar, bazı telefonlar).
