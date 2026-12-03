# NSPanel EU – SONER SMART HOME ekranı

Raporlar: `NSPANEL-INCELEME-RAPORU.md`, `ASAMA1-RAPOR.md`, `ASAMA2-TEST-RAPORU.md`, `ASAMA2-DUZELTME-RAPORU.md`, `ASAMA3-RAPOR.md`.

## Üretme ve test (PC'de, hiçbir cihaza dokunmaz)
```
node araclar/arayuz-yap.mjs          # tanım + doğrulama + BILESEN-LISTESI.md
powershell -File araclar/resim-uret.ps1   # 7 resim (480x320)
node node-red/build-flow.mjs         # node-red/flow.json (yüklemez)
node test/test.mjs                   # 109 test
node test/onizleme-yap.mjs           # tjc/onizleme.html
```
Arayüzde bir değişiklik: önce `arayuz-yap.mjs`, sonra sırayla yukarıdakiler.

## Henüz yapılmayanlar (her biri ayrı onayla)
1. ~~USART HMI ile `.HMI` kurup `.tft` derlemek~~ — **yapıldı (Aşama 3):** `tjc/soner_nspanel.HMI`, `tjc/derleme/soner_nspanel.tft`. Dikkat: ekran utf-8, Berry `tr()` düzeltilmeli.
2. Node-RED'e ayrı "NSPanel" sekmesini yüklemek.
3. Orijinal ekran yazılımına dönüş yolu netleşince: ESP32 yedeği, Tasmota, sürücü, ekran dosyası.
