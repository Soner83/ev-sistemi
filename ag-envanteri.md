# SONER AKILLI EV — Merkezi Ağ ve Sabit IP Envanteri
Sürüm 1.0 · 11 Aralık 2026 · Ana modem: TP-Link EX520 V · İkinci cihaz: Huawei WiFi AX2 (WS7001-22)

## 1. Ağ mimarisi
- TP-Link EX520 V: 192.168.1.1, maske 255.255.255.0, DHCP havuzu .100–.200, kira 3600 sn (tek DHCP sunucusu).
- Huawei AX2: 192.168.1.117 (rezervasyonlu), MAC A8:37:59:66:0F:B2, TP-Link Ethernet port 1. **Köprü (AP) modunda doğrulandı**, DHCP vermiyor; yönetim sayfası http://192.168.3.1. 2,4 GHz: 20 MHz, kanal 11 sabit (TP-Link kanal 1/20 MHz).
- iHost: 192.168.1.112, MAC D0:27:03:4F:39:88.

## 2. Sabit IP rezervasyonları (TP-Link, 15 adet, doğrulandı)
| Cihaz | IP | MAC |
|---|---|---|
| iHost | .112 | D0:27:03:4F:39:88 |
| Üst Kat Kamera | .126 | 5C:E5:0C:5B:17:FA |
| Dış Kapı Kamera | .127 | 5C:E5:0C:AC:09:A1 |
| Bilinmeyen cihaz | .135 | 94:A4:08:DC:1A:B4 |
| Yatak Odası Kamera | .140 | 5C:E5:0C:5D:BF:28 |
| Çocuk Odası Kamera | .138 | 44:23:7C:80:49:BE |
| iHost Tableti | .109 | 62:A6:D1:3D:CF:0D |
| NSPanel EU | .108 | 7C:87:CE:C8:26:FC |
| Oturma Odası TCL TV | .130 | 04:F4:D8:19:45:D3 |
| Yemek Odası Mi Stick | .143 | 60:35:73:F8:BD:D1 |
| Yatak Odası Mi Box | .144 | F0:B0:40:C5:37:F3 |
| Huawei AX2 | .117 | A8:37:59:66:0F:B2 |
| Nest Alt Kat | .102 | 00:F6:20:8D:8B:F4 |
| Nest Üst Kat | .103 | 20:1F:3B:89:3A:19 |
| Xiaomi Mi Control Hub | .123 | 54:EF:44:CA:D3:B3 |

## 3. Cihaz durumları
- NSPanel: eWeLink'te çevrimiçi, .108 rezervasyonu doğrulandı (ping cevap vermese de port 8081 açık).
- TCL TV, Mi Stick, Mi Box: rezervasyon ve bağlantı doğrulandı.
- Kameralar: rezervasyonlar korunuyor; bazılarının çevrimiçi durumu ayrıca doğrulanmalı.
- Nest Alt Kat .102, Üst Kat .103: rezervasyonlu (anons kodu yine de IP'yi tarayıp buluyor).

## 4. Diğer sistemler
Node-RED ve go2rtc (:1984) iHost üzerinde; NSPanel 192.168.1.108:8081; Google Nest anons entegrasyonu korunacak.

## 5. Koruma kuralları
1. 15 rezervasyonu izinsiz değiştirme. 2. iHost IP'sini değiştirme. 3. Kamera IP'lerini değiştirme. 4. Node-RED akışlarını izinsiz değiştirme/deploy etme. 5. eWeLink cihazlarını sıfırlama. 6. Huawei çalışma modunu değiştirme. 7. DHCP havuzunu izinsiz değiştirme. 8. Wi-Fi adı/şifresine dokunma. 9. MAC doğrulamadan rezervasyon oluşturma. 10. Çakışma kontrolü yapmadan cihaz ekleme.

## 6. Yeni cihaz prosedürü
Ad/model tespit → MAC doğrula → mevcut IP'yi öğren → rezervasyon tablosunu kontrol et → çakışma kontrolü → sabit IP gerekli mi değerlendir → Soner'e öner → açık onay olmadan rezervasyon yok.

## 7. Hedef
Tek merkezden IP yönetimi, güvenilir kamera bağlantıları, kesintisiz iHost/Node-RED, kararlı NSPanel ve TV'ler, kontrollü cihaz ekleme, değişikliklerin kaydı.

**ANA KURAL: ÇALIŞAN SİSTEMİ BOZMA. ÖNCE ANALİZ ET, SONRA ONAY AL, EN SON UYGULA.**

## Değişiklik kaydı
- 2026-12-11: NSPanel .108, TCL .130, Mi Stick .143, Mi Box .144 rezervasyonları eklendi (7 → 11). Önceki liste yedeği: `ev-paneli\yedek\modem-rezervasyon-oncesi-20261211.txt`. Modem yazma/okuma: `tablet-internet\modem-oku.ps1`, `modem-yaz.ps1` (JSON'daki tırnaklar PowerShell 5.1'de `\"` ile kaçırılmalı).
- 2026-12-11 (2): Huawei .117, Nest .102 ve .103 rezervasyonları eklendi (11 → 14). Önceki liste yedeği: `ev-paneliyedekmodem-rezervasyon-oncesi-20261211b.txt`.
- 2026-12-11 (3): Xiaomi Mi Control Hub .123 rezervasyonu eklendi (14 → 15). Yedek: `ev-paneliyedekmodem-rezervasyon-oncesi-20261211c.txt`.
