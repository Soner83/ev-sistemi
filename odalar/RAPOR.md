# SONER SMART HOME – ODALAR · Aşama 1–2 raporu (2026-12-09)

## Yapılanlar
Yalnız okuma yapıldı. iHost, Node-RED, CAST panoları, kamera ve ağ ayarlarına yazılmadı.
Bu klasörde yerel bir önizleme hazırlandı (`odalar.html`, `sunucu.mjs`, `ornek-veri.js`).

## CAST ne destekliyor
- Birden çok bağımsız pano var (şu an: HOŞ GELDİNİZ ve ⚙ SİSTEM). Üçüncüsü eklenebilir.
- Kart en çok 6×6. Kart başka sayfaya geçemez, tam ekran olamaz.
- Pano 12 ya da 16 sütun olabiliyor. 12 sütunda iki 6×6 kart yan yana ekranı doldurur.

**Seçilen yöntem:** solda oda kartları, sağda dokunulan odanın cihazları (iki kart).
Aynı sayfa tablet tarayıcısında tam ekran da açılabilir (oda kartı → oda ekranı → geri).

## Onaydan sonra yapılacaklar
1. Node-RED'e yeni, ayrı bir "Odalar" sekmesi (yalnız bu sekme yüklenir): `/odalar` sayfası ve 2 yeni iHost UI kartı.
2. Yeni CAST panosu "SONER SMART HOME – ODALAR" (12 sütun, iki 6×6 kart). iHost girişi gerekir.
3. Cihaz denemesi ve tablette yatay ekran kontrolü.

Cihaz okuma/komut mevcut `/panel/api/*` ve `/tvac/api/*` adreslerinden yapılır; onlar değişmez.

Geri alma: yeni panoyu sil, yeni sekmeyi sil, 2 UI kartını sil.

## Odası belli olmayan, eklenmeyen cihazlar
Oda sıcaklığı + Kombi, Vantilatör, Annem Priz, TV Led, Kapı Üstü Led, Kapı kamerası + Dış Kamera prizi, Hub Lambası.

## Listede olmayan odalar
Yemek Odası (ışık, pencere), Banyo (ışık), Alt Kat Koridor (ışık, süpürge).

## Olmayan özellik
Mutfak ve Çocuk Odası'nda sıcaklık sensörü yok; gösterilmiyor.

## Henüz denenmeyen
Gerçek komut, canlı kamera, TV durumu, CAST içinde iki kartın haberleşmesi, tabletteki gerçek boyut.
Oda resimleri çizimdir; gerçek oda fotoğrafı verilirse onlar konur.
