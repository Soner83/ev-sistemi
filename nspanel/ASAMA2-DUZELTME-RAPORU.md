# NSPanel EU · Aşama 2 Düzeltme Raporu (2026-12-02)

**Yapılmayanlar:** NSPanel'e bağlanma ya da yükleme yok, firmware yok, iHost ayarı yok, Node-RED'e deploy yok, mevcut akışlara dokunulmadı.
Canlı sistemden yalnız `GET /panel/api/devices` okundu.

## 1. LED eşleşmeleri (iHost listesinden doğrulandı)

iHost'ta LED için 7 kontrol var: 5 ayrı LED cihazı + iki duvar anahtarında "LED" adlı birer kanal.

| iHost'taki kayıt | Seri no | Tür | NSPanel'de |
|---|---|---|---|
| 🌈 TV LED | 2b24da63… | ayrı cihaz | **led0 · TV LED** |
| 🌈 PERDE LED | 15eb0f13… | ayrı cihaz | **led1 · PERDE LED** |
| 🌈 MUTFAK LED | 944b8891… | ayrı cihaz | **led2 · MUTFAK LED** |
| 💡 MUTFAK anahtarı, kanal 2 ("🌈 MUTFAK LED") | 84b80651… | kanal | **led3 · MUTFAK LED 2** |
| 🌈 KAPI ÜSTÜ LED | f74b834b… | ayrı cihaz | **led4 · KAPI ÜSTÜ LED** |
| 🌈 ÇOCUK O. LED | 0xa4c138086eefffff | ayrı cihaz (Zigbee priz) | **led5 · ÇOCUK ODASI LED** |
| 💡 OTURMA ODASI anahtarı, kanal 1 ("🌈 PERDE LED") | 68ce3dd1… | kanal | **yok** (seçiminiz) |

- **MUTFAK LED ile MUTFAK LED 2 aynı cihazın kanalları değil**, iki ayrı iHost cihazı: biri ayrı LED cihazı (944b…), diğeri Mutfak duvar anahtarının 2. kanalı (84b8…). Aynı şeridi sürüp sürmedikleri kayıtlardan anlaşılmıyor.
- MUTFAK LED 2, aynı anahtarın 1. kanalındaki Mutfak lambasıyla karışmıyor (testle doğrulandı).
- Tekrar eden eşleşme yok: 6 LED'in cihaz + kanal çiftleri farklı.

## 2. HEPSİNİ KAPAT kapsamı

Toplam **11 çıkış** kapanır: **2 panel içi röle + 8 iHost komutu** (Mutfak anahtarının iki kanalı tek komutta).

| # | Nereye | Komut | Kapsadığı |
|---|---|---|---|
| A | NSPanel Röle 1 (panel içinde) | kapat | AVİZE 1 |
| B | NSPanel Röle 2 (panel içinde) | kapat | AVİZE 2 |
| 1 | 💡 HOL | `power: off` | HOL |
| 2 | 💡 MUTFAK anahtarı | `toggle 1: off, 2: off` | MUTFAK + MUTFAK LED 2 |
| 3 | 💡 YEMEK ODASI | `power: off` | YEMEK ODASI |
| 4 | 🌈 TV LED | `power: off` | TV LED |
| 5 | 🌈 PERDE LED | `power: off` | PERDE LED |
| 6 | 🌈 MUTFAK LED | `power: off` | MUTFAK LED |
| 7 | 🌈 KAPI ÜSTÜ LED | `power: off` | KAPI ÜSTÜ LED |
| 8 | 🌈 ÇOCUK O. LED | `power: off` | ÇOCUK ODASI LED |

- **Perde 1 ve Perde 2'ye hiçbir komut gitmez** (testle doğrulandı).
- Oturma Odası anahtarına komut gitmez.
- Hiçbir komut "aç" değildir.

## 3. Test sonuçları

**109 geçti, 0 kaldı** (`node test/test.mjs`; tam çıktı `test\son-test-ciktisi.txt`)

- Eski 84 testin hepsi yeniden geçti.
- **Yeni 17 test – LED eşleşmeleri:** 6 LED'in seri no, kanal ve iHost adı birebir; tekrar yok; Mutfak LED ≠ Mutfak LED 2; Mutfak lambasıyla çakışma yok; Oturma anahtarı hiç yok; ekrandaki sıra doğru; her LED dokunuşu yalnız kendi cihazına gider.
- **Yeni 9 test – HEPSİNİ KAPAT:** tam 8 iHost komutu; cihaz ve komutlar yukarıdaki tabloyla birebir; perdelere komut yok; "aç" komutu yok; Oturma anahtarına komut yok; 9 iHost çıkışı kapsamda; Berry iki avize rölesini kapatıyor; ekrandaki tuş doğru anahtarı gönderiyor.

(Sayım: eski bölümler artık 83 test: 1. bölümdeki "kanal var mı" denetimi eskiden iki kanallı LED için 2 kezdi, şimdi tek kanallı LED kaldığı için 1 kez. 83 + 17 + 9 = 109.)

## 4. Değişen dosyalar

| Dosya | Değişiklik |
|---|---|
| `node-red/mantik.js` | LED eşleşmesi: Oturma k1 çıktı, ÇOCUK O. LED girdi, sıra yenilendi |
| `araclar/arayuz-yap.mjs` | LED sayfası adları: TV, Perde, Mutfak, Mutfak 2, Kapı Üstü, Çocuk Odası |
| `test/test.mjs` | 3b (LED) ve 3c (HEPSİNİ KAPAT) bölümleri eklendi |
| `tjc/arayuz.json` | Yeniden üretildi |
| `tjc/resimler/led_kapali.png`, `led_acik.png` | Yeni LED adlarıyla yeniden çizildi |
| `tjc/onizleme.html` | Yeniden üretildi |
| `node-red/flow.json` | Yeniden üretildi (mantik.js gömülü) — **yüklenmedi** |
| `test/ornek-liste.json` | Canlı listeden yenilendi (salt okuma) |
| `test/son-test-ciktisi.txt` | Yeni: test çıktısı |
| `ASAMA2-DUZELTME-RAPORU.md` | Bu rapor |

Değişmeyenler: `berry/soner_nspanel.be` (avize kapatma zaten vardı), `araclar/resim-uret.ps1`, `tjc/BILESEN-LISTESI.md` (bileşen adları/konumları aynı).

## Sonraki adım (onayınızı bekliyor)
USART HMI editörünün kurulması ve `.tft` derlenmesi. Panele bağlanma/yükleme yine yok.
