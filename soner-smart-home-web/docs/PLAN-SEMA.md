# plan.json — tek merkezi ev verisi (Aşama 3)

Konum (canlıda, Aşama 6'dan itibaren): iHost Node-RED `/data/ssh/plan.json`.
Okuma `GET /ssh/api/plan`, yazma `PUT /ssh/api/plan` (yalnız 192.168.1.x, her yazmada önceki sürüm `/data/ssh/yedek/` altına).
Cihaz **durumu** burada tutulmaz; o her zaman iHost'tan canlı gelir. Burada sadece **yerleşim** var.

## Yapı

```jsonc
{
  "surum": 1,
  "birim": "m",                       // tüm ölçüler metre
  "katlar": [
    {
      "id": "alt", "ad": "Alt Kat", "yukseklik": 0, "tavan": 2.7,
      "odalar": [
        {
          "id": "salon", "ad": "Salon", "tip": "salon",   // tip listesi aşağıda
          "x": 0, "z": 0, "en": 5, "boy": 4,              // sol-üst köşe (x,z) + boyut; dikdörtgen
          "renk": "#d9cbb5",                              // isteğe bağlı, zemin rengi
          "kapilar":   [ { "duvar": "dogu", "konum": 1.2, "en": 0.9 } ],
          "pencereler":[ { "duvar": "kuzey", "konum": 2.0, "en": 1.4, "alt": 0.9, "yukseklik": 1.2 } ],
          "mobilya":   [ { "tip": "kanepe", "x": 1, "z": 3, "aci": 0 } ]
        }
      ]
    }
  ],
  "cihazlar": [
    // iHost seri no (+ çok kanallı anahtarda kanal) → oda + konum
    { "seri": "0x00124b002b7c5175", "kanal": null, "oda": "salon", "x": 2.5, "z": 0.2, "h": 1.8 }
  ]
}
```

- `duvar`: `kuzey` (üst kenar), `guney`, `dogu` (sağ), `bati`. `konum` = duvarın başından metre.
- Oda tipleri: `salon`, `mutfak`, `yemek`, `yatak`, `cocuk`, `antre`, `banyo`, `balkon`, `merdiven`, `koridor`, `diger`.
- Mobilya tipleri: `kanepe`, `yatak`, `masa`, `sandalye`, `dolap`, `tv`, `tezgah`, `buzdolabi`, `klozet`, `dus`, `lavabo`, `koltuk`.
- **Gerçek şekilli kat (2026-11-26):** katta `izgara: {boyut: 0.1, w, h, veri}` varsa odalar dikdörtgen değil, hücrelerden çizilir.
  `veri` = w×h karakter, satır satır (satır 0 = kuzey/ekranda üst): `.` boş, `a` = `odalar[0]`, `b` = `odalar[1]`…
  Duvarlar oda sınırlarından otomatik; iki oda arasındaki en uzun ortak sınırın ortasına 0,9 m kapı boşluğu açılır (gerçek kapı yeri bilinmiyor).
  Odanın `x,z,en,boy` = çevreleyen dikdörtgen, `merkez` = etiket/odak noktası, `alan` = m². Üretici: `araclar/haritadan-plan.mjs` (robot süpürge haritalarından) → `plan-ev.json`.
- Mobilya `x,z` = mobilyanın **merkezi** (kat koordinatı); `aci` 0/90/180/270.
- Cihaz `x,z` kat koordinatıdır (oda içi değil); `h` yerden yükseklik (simge yüksekliği).
- Planda olmayan cihaz = "yerleştirilmemiş" listesinde görünür, silinmez.
- iHost'tan kaybolan cihazın kaydı silinmez, "bulunamadı" diye gösterilir.

Örnek dosya: `plan-ornek.json` (gerçek ölçüler kullanıcıdan gelince değiştirilecek).
