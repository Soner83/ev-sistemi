# FENERBAHÇE LIVE

Fenerbahçe maçlarını API-Football'dan izler; gol/kart/devre/final gibi gelişmeleri Nest hoparlörlerinden (HEPSİ) ve Telegram'dan bildirir.
Yönetim ekranı: `http://192.168.1.112:1880/fenerbahce` (yalnız ev ağı).

**Durum: HAZIRLIK AŞAMASI. iHost'a/Node-RED'e hiçbir şey yüklenmedi, hiçbir yeniden başlatma yapılmadı.** Yükleme için ayrı kullanıcı onayı gerekir.

## Dosyalar
| Dosya | Görev |
|---|---|
| `cekirdek.js` | Tüm mantık (olay farkı, gece kuralı, bütçe, metinler). Hem Node-RED'e gömülür hem testlerde kullanılır |
| `build-flow.mjs` | `flow.json` üretir (yeni, bağımsız sekme). `yukle --onayli` olmadan hiçbir yere bağlanmaz |
| `sayfa.html` | Yönetim ekranı (lacivert/sarı) |
| `flow.json` | Üretilmiş Node-RED sekmesi (20 düğüm, anahtar içermez) |
| `test/test.mjs`, `test/flow-test.mjs`, `test/onizleme.mjs` | Sahte veriyle testler ve ekran önizlemesi (`test/*.png`, `test/*rapor.txt`) |

## Kurallara uyum
- Yeni sekme; mevcut sekmeler, cihazlar, otomasyonlar, Nest entegrasyonu, DHCP/IP, eWeLink, Cast panoları DEĞİŞMEZ.
- Mevcut Nest anonsu yalnız `POST /anons/api/gonder {hedef:'hepsi'}` ile çağrılır (o sekmeye dokunulmaz).
- Anahtarlar `flow.json`'da değil, iHost'ta `/data/fenerbahce/kimlik.json` (0600). Yalnız yönetim ekranından yazılır, hiçbir yanıtta geri dönmez.
- Dış bağlantı yalnız `v3.football.api-sports.io` ve `api.telegram.org`.
- Home Assistant yok.

## Telegram botu (adım adım)
1. Telegram'da **@BotFather**'ı aç → `/newbot`.
2. Bot adı iste: örn. `Fenerbahce Live`. Kullanıcı adı `...bot` ile bitmeli: örn. `soner_fb_live_bot`.
3. BotFather bir **token** verir (`123456789:AA...`). Gizli tutun; kimseyle paylaşmayın.
4. Yeni botunuzu Telegram'da arayıp açın ve **/start** yazın (bu şart: bot, siz yazmadan size mesaj atamaz).
5. Yönetim ekranı → "Bağlantılar ve test" → token'ı yapıştırıp **Anahtarları kaydet**.
6. **Telegram'ı bağla** düğmesine basın: sohbet kimliğiniz otomatik bulunur, size "bağlandı" mesajı gelir.
7. **Telegram denemesi** düğmesiyle sınayın. (Token'ı sohbete yazmayın; sızarsa BotFather'da `/revoke` ile yenileyin.)

## API-Football anahtarı
1. dashboard.api-football.com → ücretsiz kayıt (kart gerekmez).
2. Panelde "My Access" → API key. Yönetim ekranına yapıştırıp kaydedin.
3. Ücretsiz plan sınırı **günlük 100 istek**. Sistem sayacı UTC 00:00'da (TR 03:00) sıfırlanır; sunucunun bildirdiği kalan değerle düzeltir.

## Akıllı sorgulama
- Maç dışında: günde ~3 istek (takvim + son maçlar + puan durumu); maç günü ayrıca maçtan 2 saat önce 1 istek.
- Canlı maç: kalan istek ve maçın kalan süresine göre aralık (60–300 sn). Devre arasında 300 sn.
- Her gün `8` istek maç sonu işleri için ayrılır. Limit bitince canlı takip durur ve bir kez "limit doldu" bildirimi gelir.
- İnternet kesilince istek harcanmaz; 30→60→120→240→300 sn üstel bekleme. Dönünce çok olay birikmişse tek "özet" okunur.

## Doğrulanması gerekenler (gerçek anahtarla ilk testte)
1. Takım kimliği 611 (Fenerbahçe) ve lig kimlikleri (203 Süper Lig, 206 Türkiye Kupası, 2 ŞL, 3 Avrupa Ligi, 848 Konferans) doğru mu.
2. **Ücretsiz planda güncel sezon (2026) verisi ve canlı maç erişimi var mı?** API-Football eskiden ücretsiz planda sezonları kısıtlıyordu; kısıt varsa yönetim ekranı üstte kırmızı uyarı gösterir.
3. Yanıt başlıkları `x-ratelimit-requests-remaining/limit` gerçekte bu adla mı (yoksa sayaç yalnız kendi sayımına dayanır).
4. `fixtures?team=611&next=10` ertelenen (PST) maçı listeliyor mu.
5. Kendi kalesine gol ve oyuncu adı eşleşmesi (skor farkı esas alındığı için gol her durumda anons edilir; yalnız oyuncu adı eksik kalabilir).

## Bilinen sınırlar
- "GOOOL efekti" Google TTS ile uzatılmış "Goooool!" sözüdür (mevcut anons sistemi yalnız metni okuyabilir). Gerçek tribün sesi için ayrı bir ses dosyası + Cast çağrısı gerekir; bu, Anons sekmesine dokunmak demektir, yapılmadı.
- Gece = 23:00–08:00 (İstanbul). Gece sesli: FB golü, rakip golü, kırmızı kart, maç sonu (+ puan durumu). Diğerleri hoparlörde susar, Telegram'a **sessiz bildirim** (bildirim sesi çalmaz) olarak gider.
- Hoparlör bir önceki anonsu bitirmemişse (429) 4 sn arayla 6 kez yeniden denenir.
- Tarayıcı ekranı Cast kartı olarak ayrıca eklenmedi (iHost yönetim girişi gerekir).

## Yükleme (ONAYDAN SONRA)
1. Yedek: `oto-kopya\yedek.ps1` (zaten günlük çalışır) + elle bir yedek.
2. `node build-flow.mjs yukle --onayli` → yalnız YENİ sekme eklenir (`POST /flow`), `tab-id.txt` oluşur.
3. Yönetim ekranından anahtarları gir, Telegram'ı bağla, testleri yap. Anahtar girilene kadar motor hiçbir dış istek atmaz.
4. Geri alma: `DELETE /flow/<tab-id>` (+ iHost'ta `/data/fenerbahce` klasörü silinebilir).
