# SONER SMART HOME – NSPanel EU · Aşama 2 Test Raporu (2026-12-02)

**Durum:** Dosyalar hazır. **Hiçbir şey yüklenmedi**: NSPanel'e bağlantı/yazma yok, firmware yok, iHost değişikliği yok, Node-RED'e deploy yok.
Canlı sistemden yalnız bir okuma yapıldı: `GET /panel/api/devices` (cihaz listesi).

## Dosyalar (`nspanel\`)

| Dosya | Ne |
|---|---|
| `araclar\arayuz-yap.mjs` | **Tek kaynak**: 4 sayfa, 56 bileşen, olay kodları, yazı tipleri, renkler + doğrulayıcı |
| `tjc\arayuz.json` | Üretilen tanım (resim üretici, önizleme ve test bunu okur) |
| `tjc\BILESEN-LISTESI.md` | USART HMI editöründe adım adım kurulum listesi (konum, boyut, resim no, olay kodu) |
| `araclar\resim-uret.ps1` → `tjc\resimler\*.png` | 7 ekran resmi, 480×320 (Windows'un kendi çizimiyle) |
| `tjc\onizleme.html` | Ekranın tarayıcıda birebir taklidi (sahte veriyle dokunulabilir) |
| `berry\soner_nspanel.be` | Panelde çalışacak sürücü (Tasmota + Berry) |
| `node-red\mantik.js` | Cihaz eşleme ve komut planı (test edilebilir, işlev düğümüne gömülür) |
| `node-red\build-flow.mjs` → `node-red\flow.json` | **Ayrı** "NSPanel" sekmesi; yalnız dosya üretir, yükleme kodu yok |
| `test\test.mjs` | 84 otomatik test |

## Ekranlar

| Sayfa | İçerik |
|---|---|
| **Ana** | Saat (24 saat), Türkçe tarih, Oturma Odası sıcaklık + nem (Cosa), AVİZE 1, AVİZE 2, HOL, MUTFAK, YEMEK ODASI, PERDE ›, LED ›, HEPSİNİ KAPAT |
| **Perde** | Perde 1 / Perde 2 / İkisi Birden: AÇ · DURDUR · KAPAT, her perde için açıklık çubuğu ve "%60 açık" |
| **LED** | 6 LED ayrı ayrı: TV LED, PERDE LED, PERDE LED 2 (Oturma anahtarı k1), MUTFAK LED, MUTFAK LED 2 (Mutfak anahtarı k2), KAPI ÜSTÜ LED + Tümünü aç / kapat |
| **Gece** | Siyah zemin, büyük mor saat, tarih, sıcaklık/nem. 60 sn dokunulmazsa açılır; 22:00–07:00 parlaklık %8, gündüz %30. Dokununca ana ekran. |

Tasarım: siyah zemin, neon mavi `#00d4ff` + mor `#a64dff`; açık ışık = parlayan mor çerçeve, açık LED/perde = mavi.

## Avizeler (iki bağımsız röle)
- AVİZE 1 = Röle 1 + sol tuş, AVİZE 2 = Röle 2 + sağ tuş (Tasmota'nın varsayılan bağı).
- Ekrandaki avize kutuları röleyi **panelin içinde** açar; ağ, iHost, Node-RED kopsa da çalışır.
- Tuşa basınca ekran anında güncellenir (`Power1#State` / `Power2#State` kuralları).
- "Hepsini kapat" iki avizeyi de kapatır; perdelere dokunmaz.

## Test sonuçları

**Otomatik: 84 geçti, 0 kaldı** (`node test/test.mjs`)

| Bölüm | Sonuç |
|---|---|
| 1. Cihaz eşleme: 11 cihaz + Cosa canlı listede var, kanallar ve perde kontrolü doğru | ✓ |
| 2. Durum: 6 LED, 2 perde, sıcaklık "21,3" biçimi, nem; çevrimdışı → "Yok"; perde %30 kapalı → %70 açık | ✓ |
| 3. Komut planı: ekrandaki 23 anahtarın hepsi; Hepsini kapat = 8 cihaz (Mutfak k1+k2 tek komut), perdeye dokunmaz; yalnız power/toggle/motor-control | ✓ |
| 4. Node-RED işlevleri **sahte sunucuya karşı**: durum 200; komut 8 PUT; dış adres 403 (istek gitmez); bozuk anahtar 400 | ✓ |
| 5. Ekran–sürücü uyumu: sürücünün yazdığı 39 bileşenin hepsi ekranda var; yazılar alanlara sığıyor | ✓ |
| 6. Türkçe: UTF-8 → iso-8859-9 → geri aynı (ÇĞİÖŞÜçğıöşü°·, gün ve ay adları); 4 yazı tipinin tüm karakterleri | ✓ |
| 7. Berry kaba sözdizimi (blok/tırnak sayımı) | ✓ |
| Arayüz doğrulayıcı: ekran dışı, çakışan dokunma alanı, ad > 14 harf, bilinmeyen TJC komutu, eksik karakter | hata yok |

**Tarayıcı önizlemesi** (canlı veriden durum, dokunuşlar sahte): avize aç/kapa, Hol, Perde sayfası (İkisi Aç → iki perde "%100 açık", Perde 1 Kapat → "Kapalı"), LED tek tek ve tümü, Hepsini kapat (8 komut), sayfa geçişleri, gece ekranı — hepsi beklendiği gibi.

## Doğrulanamayanlar (dürüst liste)

1. **TJC derlemesi yapılamadı.** `.HMI` dosyası yalnız TJC'nin Windows editörüyle (USART HMI) oluşturulup derlenir. Dosya biçimi kapalı. Bunun yerine her şey `BILESEN-LISTESI.md`'de hazır; editörde kurulum ~56 bileşen elle girilir (ya da ileride ben ekran kontrolüyle girerim). Editörün indirilmesi sizin onayınızı ister.
2. **Berry kodu çalıştırılmadı** (PC'de Berry yorumlayıcısı yok); yalnız kaba denetim yapıldı. Tasmota'da ilk açılışta hata çıkarsa düzeltilir.
3. Ekran seri pinleri (RX 17 / TX 16, 115200) ve `webclient.set_timeouts` topluluk sürücülerinden bilinen değerler; panelde doğrulanmadı.
4. Yazı genişlikleri yaklaşık hesaplandı; gerçek TJC yazı tipiyle 1–2 px fark olabilir.

## ⚠ Orijinal ekran yazılımına geri dönüş (araştırma)

- ESP32'nin tam yedeği kabloyla alınır ve geri yazılabilir.
- **Ekranın (TJC) orijinal dosyası ESP32 yedeğinde yok ve ekrandan geri okunamıyor.**
- Orijinal TJC dosyasını sağlayan ya da geri yükleme yöntemini doğrulayan güvenilir bir kaynak **bulunamadı**. Olası yol: ESP32 yedeği geri yazılınca cihaz eWeLink'e döner, eWeLink uygulamasındaki NSPanel güncellemesi ekranı da yeniden yükleyebilir — **doğrulanmadı**.
- Sonuç: Bu konu netleşmeden firmware değişikliği önermiyorum (kuralınızla aynı). Seçenekler: SONOFF desteğine orijinal ekran dosyasını sormak, ya da bu riski bilerek kabul etmek.

## Sizden beklenen kararlar
1. LED listesi doğru mu? (Çocuk Odası Led ekranda yok; istenirse bir LED'le değiştirilir.)
2. Tasarım onayı (önizleme: `tjc\onizleme.html`).
3. Sonraki adım için onay: USART HMI editörünün kurulup `.tft` derlenmesi (yine panele yükleme yok).
