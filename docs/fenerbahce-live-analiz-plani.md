# FENERBAHÇE CANLI — Analiz ve Plan (2026-12-12)

Durum: **yalnız inceleme yapıldı.** Canlıya hiçbir şey yazılmadı, deploy yok, yeniden başlatma yok, API anahtarı alınmadı. Onay bekleniyor.

## 0. GÜNCELLEME (2026-12-12): veri kaynağı değişti
- API-Football ücretsiz planı **2025/2026 sezonunu vermiyor** (yalnız 2022–2024) → elendi (anahtar `gizli\apikey.txt`'de duruyor, kullanılmıyor).
- **Seçilen: ESPN herkese açık futbol verisi** (anahtarsız, ücretsiz, resmî olmayan): `site.api.espn.com/apis/site/v2/sports/soccer/<lig>/{scoreboard|summary?event=ID|teams}` ve `.../apis/v2/sports/soccer/<lig>/standings`. Ligler: `tur.1`, `uefa.europa`, `uefa.champions`, `uefa.europa.conf`. Fenerbahçe takım no: **436**. Denendi: puan durumu (18 takım), maç listesi, `keyEvents` (gol, kırmızı/sarı kart, değişiklik, dakika ile).
- Risk: resmî API değil, haber vermeden değişebilir; canlıda 15–60 sn gecikme olabilir. Adapter katmanı sayesinde kaynak değişirse akış değişmez. Telegram: bot `@soner_fb_live_bot`, token/sohbet no `gizli\`'da, test mesajı geldi.

## 1. Mevcut sistem (salt okunur bakıldı)
- iHost .112, Node-RED **4.1.11**. Yönetim erişimi token'lı; yalnız GET ile bakıldı.
- **Nest anonsu çalışıyor:** sekme "Google Anons+Müzik" (`e487c6f806414576`). Kaynak: `google-anons\flow.json`, `build-flow.mjs`.
  - Hoparlörler: Üst Kat .103 (Oturma Odası speaker), Alt Kat .102 (DHCP rezervasyonlu; kodda eski IP .149/.119 yedek, otomatik bulur).
  - Yöntem: Türkçe TTS (Google Translate ses adresi) + Cast (castv2, Default Media Receiver). Uç noktalar: `POST /anons/api/gonder`, `GET /anons/api/hoparlorler`.
  - **Yeni akış bu uç noktayı çağırır; mevcut sekmeye dokunulmaz.**
- **Telefon bildirimi için hazır altyapı YOK.** Android uygulamamız (`soner-smart-home-android`) push almıyor; FCM/ntfy/Telegram kodu bulunmadı.
- Yeni Node-RED sekmesi mevcut kuralla uyumlu eklenir (`PUT /flow/<yeni-id>`, yalnız yeni sekme; önce yedek).
- Ekran kalıbı: `/ssh`, `/anons/kart` gibi `httpNode` sayfaları; mevcut premium tasarım dili örnek alınır.

## 2. Veri servisi seçimi
| Servis | Süper Lig + Avrupa | Ücretsiz sınır | Not |
|---|---|---|---|
| **API-Football (api-sports.io)** | Evet (1000+ lig, olay/kart/sıralama) | 100 istek/gün, kart yok | **Önerilen.** Tek maç sorgusu olayları da döner. |
| football-data.org | Süper Lig ücretsizde **büyük olasılıkla yok**; skorlar gecikmeli | 10 çağrı/dk | Yedek değil, uygun değil. |
| Sportmonks | Süper Lig ücretsizde yok görünüyor | 180/saat | Ücretli. |
| TheStatsAPI | Süper Lig var | Ücretli (~50 $/ay, 7 gün deneme) | Pahalı. |
| The Odds API | Yalnız skor | Var | Gol/kart olayı yok. |

**Öneri:** API-Football ücretsiz planla başla (kart gerekmez). Süper Lig'in ücretsizde gerçekten açık olduğunu anahtar alınca ilk çağrıyla doğrularız. Canlı takipte 100/gün dar: yalnız maç penceresinde ~75 sn aralıkla sorgu ≈ 90 istek → tek maçlık günde yeter, ama çift maç/uzatma günlerinde yetmez. Gerekirse Pro (~19 $/ay, 7.500/gün).
Veri kaynağı **bağdaştırıcı (adapter) katmanı** arkasında olur: tek fonksiyon `kaynak.maclar() / kaynak.mac(id) / kaynak.siralama(lig)`; kaynak sonradan değişir, akış değişmez.

## 3. Gerekli erişimler (senden)
1. API-Football hesabı + ücretsiz API anahtarı (dashboard.api-football.com). Anahtarı **sen** sohbete yazma; `fenerbahce-live\gizli\apikey.txt` dosyasına koy (git dışı). Node-RED'e dosyadan okutulur.
2. Telefon bildirimi için bir kanal seç (aşağıda).
3. Fenerbahçe takım numarası ve lig numaraları anahtar gelince çağrıyla bulunur.

## 4. Telefon bildirimi seçenekleri
- **ntfy.sh (önerilen):** hesap yok, telefona ücretsiz uygulama, tahmin edilemez uzun konu adı + istersen şifre. Node-RED'den tek HTTP isteği.
- Telegram botu: güvenilir, ama bot oluşturma + sohbet kimliği gerekir.
- Pushover: tek seferlik ücret.

## 5. Mimari (yeni, bağımsız sekme: "FENERBAHÇE CANLI")
```
[zamanlayıcı 6 sa] -> kaynak.maclar -> program (flow context + dosya yedeği)
[dakikada 1 kontrol] -> maça 15 dk var? -> hatırlatma anonsu
[maç penceresi: başlama-5dk .. bitiş+20dk] -> kaynak.mac(id) her ~75 sn
        -> durum karşılaştır (önceki durum ile fark)
        -> olay üretici: BASLADI, GOL_FB, GOL_RAKIP, SARI, KIRMIZI, DEVRE_ARASI, 2.YARI, BITTI, ERTELENDI/IPTAL
        -> tekrar-önleme: olay anahtarı (maçId+dakika+oyuncu+tür) -> kalıcı dosya
        -> anons metni -> POST /anons/api/gonder  (+ ntfy)
[maç bitti, Süper Lig] -> kaynak.siralama -> puan, sıra, G/B/M, lider farkı, sonraki maç
[Avrupa maçı] -> ilgili turnuva sıralaması
```
- **Mükerrer önleme:** gönderilen olay anahtarları `fenerbahce-live\durum.json`'a yazılır; yeniden başlayınca aynı gol tekrar anons edilmez. Skor azalması (VAR iptali) ayrı "GOL İPTAL" olayı.
- **Hata yönetimi:** istek zaman aşımı + üstel bekleme (30 sn → 5 dk); art arda hata → `bağlantı yok` durumu, ekranda uyarı, internet gelince kendiliğinden devam. Kota bitince sorgu aralığı otomatik açılır, bildirim yalnız bir kez gider. Hiçbir yeniden başlatma yapılmaz.
- **Gece sessizliği:** 23:30–08:00 arası anons kapalı (ayarlanabilir), telefon bildirimi açık.
- **Anons dili:** Nest en-US olsa da Türkçe TTS kullandığımız için mevcut yöntem aynen kullanılır.
- **Ayarlar** (ekrandan): sesli/telefon aç-kapat, tür bazında anahtarlar (gol, kart, devre, sonuç…). Ayar dosyası `ayar.json`.

## 6. Yönetim ekranı: `http://192.168.1.112:1880/fb`
Lacivert (#0B1F4B) + sarı (#FFD400), koyu zemin; mevcut `/ssh` kart dili. Bölümler: canlı skor kartı (rakip, dakika, durum), puan durumu (FB vurgulu), son 5 / gelecek 5 maç, bildirim anahtarları, "test anonsu / test bildirimi" düğmeleri. Aşama aşama: önce ekran sahte veriyle, sonra gerçek veriyle.

## 7. Test planı
1. Sahte maç simülatörü (yerel JSON akışı): her olay türü sırayla; mükerrer tekrar testi; yeniden başlatma sonrası tekrar olmaması.
2. Nest: tek kısa test cümlesi (önce Alt Kat, kullanıcı duyar).
3. Telefon: tek test bildirimi.
4. API: anahtarla ilk çağrılar (Süper Lig açık mı, sezon, kota).
5. Gerçek maçta izleme modu: önce yalnız telefon, sonra anons açılır.
6. Hata: interneti kesme taklidi (istek hatası simülasyonu), kota bitişi.

## 8. Aşamalar (her biri onayla)
- A1: Veri servisi + anahtar + bildirim kanalı seçimi (senden).
- A2: Kod yazımı (Codex/Gemini), yerel simülatör testi; canlıya yazma yok.
- A3: Yeni sekme canlıya (yedekli, `PUT /flow/<yeni-id>`), yalnız test modunda.
- A4: Ekran `/fb` + iHost kartı (isteğe bağlı).
- A5: Gerçek maçla doğrulama, anons açma.

## 9. Riskler
- Ücretsiz kota (100/gün) ve Süper Lig'in ücretsizde açık olup olmadığı → ilk çağrıyla doğrulanır.
- Veri gecikmesi canlı yayına göre 15–60 sn olabilir (TV'den geç/önce gelebilir).
- Hoparlör kapalı/çevrimdışıysa anons atlanır, telefon yedeği devreye girer.
- Mevcut akışlar, DHCP, eWeLink, Home Assistant: dokunulmaz.
