# FENERBAHÇE CANLI — yönetim ekranı (SPEC-EKRAN)

Görev: (1) `fenerbahce-live\ekran\fb.html` (tek dosya, satır içi CSS+JS, **dış bağımlılık/CDN/yazı tipi indirme yok**), (2) `build-flow.mjs`'i güncelle: ekranı `GET /fb` ucundan sun, durum verisini genişlet. **Canlıya istek atma, deploy etme, `gizli\` klasörüne dokunma.** `test/flow.test.mjs`, `test/entegrasyon.test.mjs`, `test/simulator.mjs`, `test/durum.test.mjs` Claude'un, değiştirme (yalnız kendi eklediğin yeni test dosyaları serbest).

## Veri (build-flow.mjs değişikliği)
- FB MOTOR: her 30 dakikada bir (ya da ilk turda) program içinde geçen her lig için `puanDurumu(lig)` çek (örn. `tur.1`, `uefa.champions`), `flow.set('fbTablo', { 'tur.1': [...Puan], 'uefa.champions': [...] })` ve `durum.json`'a `sonTablo` zamanını yaz (hata olursa eskiyi koru, ana akışı bozma; tablo hatası `hata.sayi`'yı artırmasın).
- `fbDurum` (ve `GET /fb/api/durum` yanıtı) genişlesin: `tablo` (yukarıdaki nesne), `ligAdlari` ({kod: 'Süper Lig', ...}), mevcut alanlar aynen kalsın (`program.sonraki`, `program.onceki`, `canli`, `puan`, `ayar`, `hata`, `guncelleme`). Sıradaki maç için `program.sonraki[0]`.
- `GET /fb/api/durum` yedek yanıtı (henüz motor çalışmadıysa) `tablo: {}` ve `ligAdlari` içersin.
- Yeni: `http in GET /fb` → işlev (yalnız yerel istekler; aksi 403) → `http response` (`content-type: text/html; charset=utf-8`, `cache-control: no-store`). HTML, derleme sırasında `ekran/fb.html` dosyasından okunup işlev gövdesine **gömülür** (güvenli kaçış: `JSON.stringify`).
- Ayar uçları mevcut: `POST /fb/api/ayar` (`sesli`, `telefon`, `anonsHedef`, `turler`, `sessizSaat`) ve `POST /fb/api/test` (`kanal: telegram|anons`). Ekran bunları kullanır.

## Ekran (`fb.html`) — tasarım
Marka: **lacivert, sarı, koyu zemin**; premium, sakin, bol boşluk. Renkler: zemin `#060E24`→`#0A1A3F` hafif dikey gradyan; kart `#0F2352` (üstte ince `rgba(255,212,0,.12)` çizgi), vurgu sarı `#FFD400`, ikincil metin `#9FB0D6`, ana metin `#F4F7FF`; galibiyet `#2ECC71`, beraberlik `#F5A623`, mağlubiyet `#FF5A5F`. Yazı tipi: sistem (`system-ui, "Segoe UI", Roboto`), büyük skor rakamları ince-kalın kontrastlı. Köşe yarıçapı 18–22 px, yumuşak gölge. **Emoji kullanma**; simgeler satır içi SVG. Duyarlı: telefon (dik, tek sütun), tablet (iki sütun), TV/geniş ekran (üç sütun). Dokunma hedefleri ≥ 44 px. Karanlık-yalnız tasarım.

Bölümler (üstten aşağı):
1. **Başlık**: "FENERBAHÇE CANLI" (sarı vurgulu), sağda durum çipi: "Canlı bağlı" (yeşil nokta) / "Kaynak hatası" (kırmızı, `hata.mesaj` küçük) / "Son güncelleme 12:41" (İstanbul saati). Sarı-lacivert ince çubuk motifi (Fenerbahçe formasını anımsatan, abartısız).
2. **Maç kartı (büyük)**: canlı maç varsa: ev - skor - deplasman (FB tarafı vurgulu), dakika, durum etiketi (CANLI nabız animasyonu / DEVRE ARASI), lig adı. Canlı yoksa sıradaki maç: takımlar, lig, tarih+saat (İstanbul), **geri sayım** (gün saat dk, saniyede bir güncellenir). Maç yoksa "Yaklaşan maç yok".
3. **Puan durumu**: lig seçici sekmeler (Süper Lig, Şampiyonlar Ligi... `tablo` anahtarlarından); tablo: Sıra, Takım, O, G, B, M, Av, P; **Fenerbahçe satırı sarı vurgulu** ve her zaman görünür (tablo uzunsa ilk 6 + FB çevresi/ya da kaydırılabilir kutu içinde FB satırına otomatik kaydır); lider satırı ince altın işaret. Üstte özet: "Fenerbahçe · 5. sıra · 24 puan · Liderle fark 11".
4. **Son maçlar / Gelecek maçlar**: iki liste (5'er): tarih (İstanbul), lig rozeti, rakip, ev/dep, sonuç skoru + G/B/M rozeti (son maçlar için FB perspektifinden).
5. **Bildirimler**: büyük anahtarlar (toggle): "Sesli anons", "Telefon bildirimi"; "Anons nereden çalsın" (3 düğmeli seçici: Üst Kat / Alt Kat / İkisi); "Bildirim türleri" (11 anahtar: Hatırlatma, Maç başladı, Fenerbahçe golü, Rakip golü, Sarı kart, Kırmızı kart, Devre arası, İkinci yarı, Maç sonu, Puan bilgisi, Erteleme/iptal); "Sessiz saat" (başlangıç/bitiş saat seçici, varsayılan 23:30–08:00; sessiz saatte anons susar, telefon devam). Değişiklik anında `POST /fb/api/ayar` ile kaydedilir (iyimser güncelleme, hata olursa geri al + küçük uyarı). 
6. **Test**: "Telefona test gönder" düğmesi; "Anons testi" düğmesi (tıklayınca onay: "Hoparlörden test cümlesi çalınacak, devam?"; sesli kapalıysa düğme pasif ve neden yazılı).
7. Alt bilgi: veri kaynağı "ESPN", küçük, soluk.

Davranış: açılışta ve her 15 sn'de `GET /fb/api/durum` (göreli adres `api/durum` değil **mutlak yol `/fb/api/durum`**); sekme arka plandayken 60 sn. Ağ hatasında ekran son veriyi gösterip çipi "Bağlantı yok" yapar, çökmez. İskelet (skeleton) yükleme durumu. Hiçbir `innerHTML`'e ham veri koyma (metinleri `textContent` ile yaz; takım adı/HTML kaçışı). Tarih/saat hep `Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul' })`. Erişilebilirlik: anahtarlar `role="switch"` + `aria-checked`, odak halkası görünür. Tek dosya boyutu makul (< 60 KB).

## Testler
Kendi `test/ekran.test.mjs`'ini yaz: `fb.html`'in dış kaynak içermediğini (`http://`/`https://` yok, `<script src`, `<link href` yok), `/fb/api/durum` ve `/fb/api/ayar`, `/fb/api/test` yollarını içerdiğini, `role="switch"` bulunduğunu doğrula; build çıktısındaki `GET /fb` düğümünün işlevinde `fbLocal` kontrolü olduğunu doğrula. `node build-flow.mjs && node --test test/` tüm testler (mevcut 63 + yeni) geçmeli. Kısa özet yaz.
