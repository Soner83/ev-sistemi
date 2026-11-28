# Kameraları HD yapmak (go2rtc'ye ekleme — senin şifrenle)

go2rtc'nin yönetim sayfası şifreli, ben giremiyorum. Mevcut SD akışlara **dokunmadan**, yanına HD kopyalarını ekleyeceksin.

1. Bilgisayarda aç: `http://192.168.1.112:1984/editor.html` → go2rtc şifreni gir.
2. `streams:` bölümünde, mevcut 4 satırın **altına** şu 4 satırı ekle (girintisi diğerleriyle aynı, 2 boşluk):

```yaml
  kapi_hd: "xiaomi://6332061609:sg@192.168.1.127?did=314460454&model=mijia.camera.v3&subtype=hd"
  ust_kat_hd: "xiaomi://6332061609:sg@192.168.1.126?did=310244710&model=chuangmi.camera.ipc019&subtype=hd"
  yatak_odasi_hd: "xiaomi://6332061609:sg@192.168.1.140?did=310418580&model=chuangmi.camera.ipc019&subtype=hd"
  cocuk_odasi_hd: "xiaomi://6332061609:sg@192.168.1.138?did=287547128&model=mijia.camera.v3&subtype=hd"
```

3. `preload:` bölümüne **ekleme** (HD yalnız izlerken açılsın, Wi-Fi'ı yormasın).
4. **Save** → iHost Docker sayfasından go2rtc'yi **yeniden başlat**.
5. Bana "HD ekledim" de. Ben iki iş yapacağım:
   - Node-RED kamera aktarmasına `_hd` adlarını eklerim.
   - TV uygulamasını önce HD'yi deneyecek, olmazsa SD'ye düşecek şekilde ayarlarım.

**Not:** Satırlardaki kamera adresleri 21.11.2026 yedeğinden alındı (`yedek-2026-11-21\go2rtc.yaml`). Editörde mevcut satırlarla karşılaştırıp aynı olduklarını kontrol et.

**Uyarılar:**
- HD daha çok Wi-Fi ister. Yatak Odası kamerasının sinyali zaten zayıf olduğu için orada donma artabilir.
- Bazı Xiaomi kameralar HD ile SD'yi aynı anda veremeyebilir. Ekledikten sonra tablet kapı görüntüsü bozulursa bu 4 satırı silip yeniden kaydetmen yeterli.
