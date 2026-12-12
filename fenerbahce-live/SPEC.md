# FENERBAHÇE CANLI — kod sözleşmesi (SPEC)

Hedef: Node.js (v26) ES modülleri, **bağımlılık yok** (yalnız yerleşik `fetch`, `fs`, `path`, `node:test`). Hepsi `C:\Users\soner\Desktop\CLAUDECODE\fenerbahce-live\src\` altında. Sonra Node-RED işlev düğümüne gömülecek, bu yüzden: saf fonksiyonlar, küçük dosyalar, global durum yok (durum parametre/dosya ile).

## KESİN YASAKLAR (iki geliştirici için de)
- Canlı sisteme bağlanma: iHost (192.168.1.x), Nest, Node-RED, Telegram API'sine **istek atma**. Testler yalnız sahte/yerel veriyle.
- Tek istisna: ESPN herkese açık API'sine **GET** (salt okunur) ile gerçek yanıt biçimini görmek serbest.
- `gizli\` klasörünü okuma/değiştirme/yazdırma. Token veya şifre koda yazma.
- Mevcut dosyaları (bu klasör dışı) değiştirme. Yalnız `fenerbahce-live\src\` ve `fenerbahce-live\test\` içine yaz.
- Emoji kullanma (Windows konsolunda sorun çıkarıyor). Metinler düz Türkçe.

## Takım ve ligler
Fenerbahçe ESPN takım no: `436`. Lig kodları: `tur.1` (Süper Lig), `uefa.europa`, `uefa.champions`, `uefa.europa.conf`.
ESPN adresleri: `https://site.api.espn.com/apis/site/v2/sports/soccer/<lig>/scoreboard`, `.../summary?event=<id>`, `.../teams/436/schedule` (varsa), puan durumu `https://site.api.espn.com/apis/v2/sports/soccer/<lig>/standings`. `summary` içinde `keyEvents` (gol, kart, değişiklik; dakikalı) var.

## Ortak veri biçimleri
**Durum kodları:** `PLANLI`, `CANLI`, `DEVRE`, `BITTI`, `ERTELENDI`, `IPTAL`.

**Mac:** `{ id, lig, tarih(ISO), ev, dep, evId, depId, fbEvMi(bool), durum, dakika(string|null), skorEv(sayi), skorDep(sayi), olaylar:[Olay] }`

**Olay (ham, kaynaktan):** `{ anahtar(string, kararlı: mac+dakika+tur+oyuncu), tur:'GOL'|'KENDI_KALESINE'|'SARI'|'KIRMIZI'|'IKINCI_SARI'|'PENALTI_GOL'|'PENALTI_KACTI', dakika(string), takimId, takim:'FB'|'RAKIP', oyuncu(string) }` (değişiklikler alınmaz)

**Puan satırı:** `{ sira, takim, takimId, oynanan, galibiyet, beraberlik, maglubiyet, atilan, yenilen, averaj, puan }`

## MODÜL A — Gemini: `src/kaynak-espn.mjs` ve `src/motor.mjs`
`kaynak-espn.mjs` (adapter; başka kaynak sonradan aynı arayüzü uygular):
- `export async function takimProgrami(takimId=436)` → `Mac[]` (tüm 4 lig, geçmiş+gelecek, tarihe göre sıralı, olaylar boş olabilir)
- `export async function canliMac(lig, macId)` → `Mac` (olaylar dolu; `summary` + `keyEvents`'ten)
- `export async function puanDurumu(lig)` → `Puan[]`
- Hepsi: 10 sn zaman aşımı, hata olursa `Error` fırlat (üst katman yönetir), `fetch` yerine enjekte edilebilir `kaynak.fetch` değişkeni (testte sahte). Ham ESPN→bizim biçim çevirisi ayrı saf fonksiyonlarda (`cevirMac(ham)`, `cevirOlaylar(ham)`, `cevirPuan(ham)`) ve **dışa aktar**, kayıtlı örnek yanıtla test edilebilsin. Örnek yanıtları `test/ornek/` altına kaydet.

`motor.mjs` (saf mantık):
- `export function farkla(onceki, simdi, gonderilenler)` → `{ olaylar:[OlayYeni], gonderilenler }`
  - `onceki`/`simdi`: `Mac` ya da `null`. `gonderilenler`: `Set` ya da dizi (gönderilmiş olay anahtarları).
  - Üretilen `OlayYeni.tip` değerleri: `MAC_BASLADI`, `GOL_FB`, `GOL_RAKIP`, `GOL_IPTAL`, `SARI`, `KIRMIZI`, `DEVRE_ARASI`, `IKINCI_YARI`, `MAC_BITTI`, `ERTELENDI`, `IPTAL`. Her biri `{ anahtar, tip, mac, dakika?, oyuncu?, takim? }`.
  - **Mükerrer yok:** aynı `anahtar` ikinci kez üretilmez. Skor değişimi (örn. 1-0 → 1-1) rakip golü sayılır; skor düşerse `GOL_IPTAL` (VAR). Önce yoktu sonra `simdi` zaten 2-0 ise (bot yeni başladı) geçmiş golleri **anons etme**, yalnız "canlı mı" durumunu al; `farkla(null, simdi, ...)` ilk görüşte `gonderilenler`e mevcut olayları ekler ve boş döner (maç bittiyse `MAC_BITTI` yalnız daha önce canlı görüldüyse).
- `export function maclariPenceresi(maclar, simdi=Date.now())` → `{ hatirlatma:[Mac] (başlamaya 14–16 dk), takip:[Mac] (başlama-5dk .. bitiş+20dk) }`.
- `export function durumYukle(dosya)` / `export function durumKaydet(dosya, durum)`: JSON dosyası; bozuksa/yoksa boş durum, yazarken önce geçici dosyaya yazıp yeniden adlandır.

## MODÜL B — Codex: `src/metin.mjs`, `src/bildirim.mjs`, `src/ayar.mjs`
`metin.mjs`: `export function anonsMetni(olay)` → `{ anons:string (en çok 170 karakter, sesli okunacak düz Türkçe), telegram:string (kısa, 1–3 satır) }`. Tipler Modül A'daki `OlayYeni.tip`'ler + `HATIRLATMA` (15 dk önce) + `SONUC_PUAN` (maç sonu puan bilgisi: `{ mac, puan:Puan, lider:Puan, sonrakiMac:Mac|null }` → puan, sıra, G/B/M, lider farkı, sonraki maç tarihi). GOL_FB çok coşkulu ("GOOOL! Fenerbahçe ..."), rakip gol sakin, kartta oyuncu adı. Avrupa maçında lig adı Türkçe ("Avrupa Ligi" vb.). Sayılar Türkçe okunuşa uygun ("1 e 0" yerine "bir sıfır"); skor "1-0" yazılmaz, "bire sıfır" gibi yazılır (`skorOku(a,b)` ayrı fonksiyon).
`bildirim.mjs`:
- `export function olustur({ anonsUrl, telegramTokenDosya, telegramSohbetDosya, kuru=true, fetch })` → `{ anonsGonder(metin,hedef), telegramGonder(metin) }`.
- **`kuru=true` varsayılan:** hiçbir ağ isteği atmaz, yalnız çağrıyı bir dizide toplar (`kuru.gonderilenler`). Gerçek mod yalnız `kuru:false` ile.
- Anons ucu: `POST <anonsUrl>` gövde `{ "metin": "...", "hedef": "hepsi" }`; yanıt 429 (`önceki anons sürüyor`) olursa 45 sn bekleyip en çok 3 kez dene (bekleme süresi enjekte edilebilir: `bekle(ms)`). Metin 180 karakteri geçmez (kes).
- Telegram: `https://api.telegram.org/bot<TOKEN>/sendMessage`, `chat_id`, `text` (URL-kodlu form); token ve sohbet no **dosyadan** okunur (yol parametre), hiçbir yere yazdırılmaz/loglanmaz. Hata: 429/ağ hatası olursa üstel bekleme ile 3 deneme, sonra hata nesnesi döndür (fırlatma).
- Sıra: anons kuyruğu (aynı anda tek anons, aralarda ≥ 8 sn), telegram kuyruktan bağımsız.
`ayar.mjs`: `export const VARSAYILAN = { sesli:true, telefon:true, turler:{ hatirlatma:true, basladi:true, golFb:true, golRakip:true, sari:true, kirmizi:true, devre:true, ikinciYari:true, bitti:true, puan:true, ertelendi:true }, sessizSaat:{ bas:'23:30', bit:'08:00' } }`; `export function ayarYukle(dosya)`, `ayarKaydet(dosya, ayar)` (bozuk dosyada varsayılan, eksik anahtarlar varsayılanla tamamlanır), `export function izinli(ayar, olayTipi, simdi=new Date())` → `{ anons:bool, telefon:bool }` (sessiz saatte anons false, telefon true; tip kapalıysa ikisi de false).

## Testler (`test/*.test.mjs`, `node --test`)
Her modül için testleri **kendisi yazar** (sahte veriyle). Claude ayrıca ayrı entegrasyon + simülatör testi yazar; o yüzden arayüzleri birebir bu sözleşmeye uydurun.
