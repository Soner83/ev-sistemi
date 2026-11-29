# AI Asistan: kurulum

Telefonda `http://192.168.1.112:1880/asistan`:
- **Komut:** "Mutfak ışığını kapat, kombiyi 21 yap" yazarsın, asistan yapar. Soru da sorabilirsin ("Hangi pencereler açık?").
- **Sabah özeti:** tarih, hava, evin durumu (açık pencere, açık ışık, kombi) ve 3 haber kısa Türkçe cümlelerle hoparlörden okunur. İstersen her sabah belli saatte kendiliğinden okur (Ayarlar).

Kurallar sunucuda uygulanır, yapay zekâ ne derse desin:
- Sensörler ve 🔥 ISITMA MODU değiştirilmez.
- Adında alarm ya da kamera geçen cihazlar için telefonda "Evet, yap" onayı istenir (60 sn geçerli).
- Yalnız mevcut `/panel/api/*` adresleri kullanılır. iHost'a doğrudan yazılmaz, Ev Paneli'nin izin listesi geçerlidir.
- Yalnız ev ağından (192.168.1.x) istek kabul edilir.

## 1) Yapay zekâ sağlayıcısı (en az biri)

Ayarlar'da 3 hazır satır var. İşaretli olanlar sırayla denenir, biri cevap vermezse sonrakine geçilir.

| Sağlayıcı | Anahtar nereden | Not |
|---|---|---|
| **Groq** | console.groq.com → API Keys (ücretsiz) | En kolayı, çok hızlı. Model `llama-3.3-70b-versatile` |
| **Gemini** | aistudio.google.com → Get API key (ücretsiz) | Türkçesi iyi. Model `gemini-2.5-flash` |
| **FreeLLMAPI** | Kendi panelinin "Keys" sayfası (`freellmapi-…`) | Birçok ücretsiz hizmeti tek adreste toplar. Aşağıya bak |

Anahtarı yalnız sen girersin (Ayarlar → Anahtar → Kaydet → "Bağlantıyı dene"). Anahtar iHost'ta `/data/ai-asistan/ayar.json` dosyasında saklanır, sayfaya yalnız son 4 hanesi gelir.

Komut yazınca cihaz adları ve durumları seçilen şirkete gönderilir. Kamera görüntüsü, şifre ya da token gönderilmez.

## 2) FreeLLMAPI nereye kurulur?

**iHost'a kurulamaz.** FreeLLMAPI'nin Docker imajı yalnız `amd64` ve `arm64` işlemciler için yapılmış. iHost'un işlemcisi (Rockchip RV1126) 32 bit ARM (`armv7`). iHost'ta doğrulamak için Docker eklentisi günlüğüne ya da `uname -m` çıktısına bakılabilir: `armv7l` görünürse kurulmaz.

Seçenekler:
- **Hiç kurma (önerilen):** Groq ve Gemini satırlarını aç. İkisi birbirinin yedeği olur, FreeLLMAPI'nin yaptığı işin aynısı.
- **Windows PC'ye kur:** Docker Desktop ya da Node.js 20 gerekir. 3,7 GB RAM'de bilgisayarı yavaşlatır ve PC kapalıyken çalışmaz. Kurarsan Ayarlar'daki FreeLLMAPI satırının adresi `http://<PC-IP>:3001/v1` ve model `auto` olur. Ev ağından erişilsin diye `HOST_BIND=0.0.0.0` gerekir.

## 3) Node-RED'e yükleme

```
node ai-asistan/build-flow.mjs          # flow.json üretir
```
- İlk kez: `POST http://192.168.1.112:1880/flow` (gövde: flow.json, başlık `x-otomasyon-token`). Dönen sekme id'si `ai-asistan/tab-id.txt` dosyasına yazılır, `build-flow.mjs` yeniden çalıştırılır.
- Sonra: `PUT /flow/<id>`.
- Yükleme öncesi yedek: `GET /flows` → `ev-paneli/yedek/flows-ai-asistan-oncesi-<tarih>.json`.
- Geri alma: `DELETE /flow/<id>`. Ayar dosyası `/data/ai-asistan/` kalır, istenirse silinir.

Bağımlılık: "Google Anons" sekmesi (`/anons/api/gonder`, `/anons/api/haber`) ve Ev Paneli API'leri.

## Deneme (değişiklik yapmadan)

- `POST /asistan/api/komut {"metin":"mutfağı kapat","kuru":true}`: hiçbir şeyi uygulamadan planı döndürür.
- `POST /asistan/api/ozet {"hedef":"ust","kuru":true}`: okumadan cümleleri döndürür. Sayfadaki "Okumadan göster" düğmesi de aynısını yapar.
