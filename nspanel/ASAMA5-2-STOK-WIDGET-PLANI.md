# NSPanel EU · Aşama 5.2 — Stok yazılımda kalıp eWeLink widget'ları (2026-12-03)

**Hiçbir değişiklik yapılmadı:** panele bağlanılmadı, iHost/Node-RED/eWeLink'e dokunulmadı. Yalnız kayıtlı iHost listesi (`test\ornek-liste.json`, ağa gitmeden) ve Sonoff'un resmî "NSPanel desteklenen cihazlar" sayfası okundu. Bu seçenekte **ekran tasarımımız (mavi-mor SONER SMART HOME) olmaz**; Sonoff'un kendi ekranı kullanılır.

## Ne yapabiliyor (kaynaklı)
- Stok NSPanel ekranında **en çok 8 widget**: cihaz, grup veya sahne ("dokun-çalıştır"). (blakadder protokol analizi + Sonoff sayfası)
- Widget olabilen cihazlar (Sonoff resmî liste): eWeLink hesabındaki Wi-Fi Sonoff cihazlar (MINIR2/R3, BASICR2/R3, TX serisi, M5 serisi, B02/B05 ampuller, S26/S31 prizler, iFan, D1, DUALR3…), Zigbee alt cihazlar (ZBMINI, ZBMicro, **ZBCurtain** perde, S26R2ZB…), ayrıca Philips Hue / Home Assistant / SmartThings tipleri.
- Termostat için sıcaklık kaynağı: NSPanel'in kendi sensörü.

## Sizin istediğiniz 8 kutu, stok ekranda
| İstek | Durum | Neden |
|---|---|---|
| AVİZE 1, AVİZE 2 | **Çalışır** | Panelin kendi iki rölesi; stokta tuşlarla ve ekranla zaten çalışır |
| HOL, MUTFAK, YEMEK ODASI | **Muhtemel, doğrulanmadı** | iHost'ta Wi-Fi (uuid'li) anahtarlar; eWeLink hesabındaysa ve modeli listedeyse widget olur. Model bilgisini iHost listesi vermiyor |
| LED'ler | **Muhtemel, doğrulanmadı** | Aynı koşul; Çocuk O. LED Zigbee priz (listede S26R2ZB tipi var) |
| PERDE 1/2 | **Büyük olasılıkla olmaz** | ZBCurtain listede var ama sizin perdeler iHost'un Zigbee ağında; eWeLink uygulamasında görünmüyordu (22.11.2026 incelemesi) |
| HEPSİNİ KAPAT | **Sahneyle olabilir** | eWeLink'te "dokun-çalıştır" sahnesi yapılıp widget olur; yalnız eWeLink hesabındaki cihazları kapatır |
| Oda sıcaklığı (Cosa), kombi, iHost sahneleri | **Olmaz** | Cosa/Xiaomi/Smart Life iHost'ta sanal cihaz; eWeLink'te çevrimdışı görünüyordu |
| 8'den fazla | **Olmaz** | Üst sınır 8 |

## Sizin yapacağınız (telefon, eWeLink uygulaması; değişiklik yapmadan bakma)
1. NSPanel'i açın → cihaz bilgisi: **firmware sürümünü** not edin (Aşama 5 için de gerekli).
2. NSPanel ayarlarında widget/ekran bölümünü açıp eklenebilir cihaz listesine **bakın**: HOL, MUTFAK, YEMEK ODASI, LED'ler, perdeler orada görünüyor mu? (Henüz eklemeyin.)
3. eWeLink'te NSPanel'e bağlı **sahne/otomasyon** var mı?
4. Gördüklerinizi (ekran görüntüsü) bana gönderin; ben tabloyu gerçeğe göre güncelleyip hangi kutuların yapılabildiğini söylerim. Ekleme/silme kararı sizde.

Sonuç ne çıkarsa çıksın bu yolda risk yok (yazılım değişmez); eksik kalan şey özel tasarım ve iHost/Cosa/perde kontrolü olur.
