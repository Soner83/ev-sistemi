# SONER SMART HOME – ODALAR · Kurulum raporu (2026-12-09)

## Kurulan
- Node-RED: yeni sekme "Odalar" (`/odalar`). Mevcut sekmelere dokunulmadı.
- iHost: 2 yeni kart (ODALAR, ODA CİHAZLARI).
- CAST: yeni pano "SONER SMART HOME – ODALAR". Diğer panolar aynen.
- 9 oda: Oturma, Mutfak, Yemek, Yatak, Çocuk, Antre/Hol, Üst Kat, Koridor, Banyo.

## Tablette denenen
Oda seçimi, TV Led aç/kapa (sonra kapalı bırakıldı), kombi bilgisi, kapı kamerası canlı görüntü.

## Denenmeyen
Perde, süpürge, TV tuşları, kombi ayarı, diğer kameralar.

## Bilinen eksikler
- Pano adı, başlık sığsın diye "SONER SMART HOME" yapıldı ("ODALAR" sol kartta yazıyor).
- Kartlar en çok 6×6 olduğu için ekranın altı boş kalıyor.
- Uzun listede (Oturma Odası) sağ kart kaydırılır.
- Oda resimleri çizim.

## Geri alma
CAST'te yeni panoyu sil, Node-RED'de "Odalar" sekmesini sil, 2 kartı sil.

## 2026-12-09 — Simgeler ve kamera kartları

Çizgi simgeler; 4 kamera ayrı 6×3 kart (pano cid 4). "Kapı" yazısı kartlarda gizli. Tablette doğrulandı.

## 2026-12-09 (kamera ve başlık)

- **2026-12-09** — AKILLI EV PANELİ (cid 4): başlık "🏠 AKILLI EV PANELİ", kamera adlarından "Kamerası" kaldırıldı. Kamera kartları artık kendi oynatıcısıyla (`/odalar/kamera`, `odalarkamera-hls.js`; `/kapi` değişmedi). Tablet H.265'i WebRTC ile açamıyor → Üst Kat ve Yatak Odası yedek yayından (birkaç sn geriden). Yatak Odası'nın 3–30 sn sürmesinin sebebi: görüntü ~7 sn'de hazır oluyor, go2rtc oturumu 5 sn'de siliyordu; artık oturum canlı tutuluyor. Tablette ölçüm: Kapı/Çocuk ~5, Üst Kat 4–4,5, Yatak 3,5–10 sn.
