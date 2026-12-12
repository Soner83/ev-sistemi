# FENERBAHÇE CANLI — Node-RED sekmesi derleyicisi (SPEC-FLOW)

Görev: `fenerbahce-live\build-flow.mjs` yaz. `node build-flow.mjs` → `fenerbahce-live\flow.json` üretir (Node-RED akış dizisi: 1 `tab` + düğümler). **Deploy etme, canlıya hiçbir istek atma, `gizli\` klasörüne dokunma.** Mevcut örnek: `..\google-anons\build-flow.mjs` (aynı kalıp: LIBS, `String.raw` işlev gövdeleri, `writeFileSync`).

## Sabitler
- Sekme: `id: "fb7a1e0000000000"`, `label: "FENERBAHÇE CANLI"`. Bütün düğüm id'leri `fb7a1e` ile başlar (16 karakter). `z` = sekme id.
- Düğüm kütüphaneleri (`libs`): `fs`, `http`, `https`.
- Veri klasörü iHost'ta: `/data/fenerbahce-live/` → `ayar.json`, `durum.json`, `program.json`; sırlar `/data/fenerbahce-live/gizli/telegram-token.txt` ve `telegram-chat-id.txt` (iHost'ta bunlar kurulum ucuyla yazılır).
- Anons ucu: `http://127.0.0.1:1880/anons/api/gonder` (mevcut akış; sadece çağrılır, değiştirilmez).
- İstanbul saati: konteyner saat dilimi UTC olabilir. `izinli()`'ye verilecek tarih: `const t=new Date(); const ist=new Date(t.getTime()+(180+t.getTimezoneOffset())*60000);` (yerel alanları İstanbul saati).

## Paketleme
`src/*.mjs` modüllerini (`ayar`, `metin`, `bildirim`, `kaynak-espn`, `motor`) **tek bir düz JavaScript metnine** çevir (Node-RED işlev düğümünde `import/export` çalışmaz): her modülü bir IIFE içine sar, `import` satırlarını sil, `export` anahtar sözcüğünü kaldır, dışa açılanları nesne olarak döndür, modüller arası bağımlılığı (`bildirim`, `kaynak-espn` vb.) bu nesnelerden ver. Üretilen metin işlev düğümlerinin başına eklenir (`COMMON`). `kaynak.fetch` ve `bildirim.olustur({fetch})` için, `http`/`https` modülleriyle yazılmış küçük bir **fetch uyarlayıcısı** ekle: `async (url, {method,headers,body}) => ({status, ok, json(){}, text(){}})`, 15 sn zaman aşımı, yönlendirme izle (en çok 3). Ağır bağımlılık yok.

## Düğümler
1. `inject` **"her dakika"**: tekrar 60 sn, `once:true`, `onceDelay:15` → **"FB MOTOR"** işlev düğümü.
2. **FB MOTOR** (işlev, `COMMON` + aşağıdaki mantık; `async`; bitişte `return null`; durum `node.status`):
   - Kilit: `flow.get('mesgul')` ve 5 dk üstü takılmayı sıfırla; bir önceki tur bitmediyse bu tur çık.
   - Dosyalar: `ayar.json` (yoksa **`VARSAYILAN` ama `sesli:false`** olarak oluştur — ilk gün anons kapalı), `durum.json` `{gonderilenler:[...son 3000], onceki:{macId:Mac(kısaltılmış)}, sonSorgu:{macId:ms}, hata:{sayi, sonraki, mesaj}, sonProgram:ms}`.
   - Program: `sonProgram` 6 saatten eskiyse (ya da `program.json` yoksa) `takimProgrami(436)` çek, `program.json` ve flow bağlamına yaz.
   - Hatırlatma: `maclariPenceresi(program).hatirlatma` içindeki maç için `HATIRLATMA|<macId>` daha önce gönderilmediyse `{tip:'HATIRLATMA', mac, dakika:'15'}` olayını gönder.
   - Takip: `takip` listesindeki her maç için en az 60 sn arayla `canliMac(lig,id)`; `farkla(onceki[id], simdi, gonderilenler)`; yeni olayları sırayla gönder (ayar+izin kontrolü, `izinli`), `onceki[id]` ve `gonderilenler` güncelle, durumu dosyaya yaz. Takip dışına çıkan maçın `onceki` kaydını sil.
   - `MAC_BITTI` olunca ek olay `SONUC_PUAN`: ilgili ligin `puanDurumu(lig)`'si (Süper Lig ya da Avrupa turnuvası), FB satırı ve lider (sıra 1), `sonrakiMac` = programdaki ilk `PLANLI` maç. Anahtar `SONUC_PUAN|<macId>`.
   - Gönderim: `kuru:false` bildirim nesnesi (`anonsUrl` yukarıdaki, token/sohbet dosya yolları yukarıdaki). **Gönderimi bekleme (await etme)**, `.catch` ile `node.warn`. İzinli ise anons + telegram. Telegram metni olay tipine göre `metin.anonsMetni(olay).telegram`.
   - Hata yönetimi: ağ/kaynak hatasında `hata.sayi++`, bir sonraki deneme `min(300, 30*2^(sayi-1))` sn sonra (`hata.sonraki`); başarıda sıfırla. Art arda 10 hatada **bir kez** Telegram'a "FENERBAHÇE CANLI: veri kaynagina ulasilamiyor" gönder (ayar `telefon` açıksa), düzelince bir kez "veri kaynagi geri geldi". Hiçbir durumda süreç/Node-RED yeniden başlatma yok.
   - `flow.set('fbDurum', {...})` özet: program (sonraki 5 + son 5 maç), canlı maç, puan, ayar, hata, güncelleme zamanı (`GET /fb/api/durum` bunu döner).
3. `http in GET /fb/api/durum` → işlev (yalnız yerel: `127.0.0.1|::1|192.168.1.x`, aksi 403) → `http response` (JSON).
4. `http in POST /fb/api/ayar` → işlev: gövdeden `sesli`, `telefon`, `turler` (mevcut anahtarlarla sınırlı), `sessizSaat` al, doğrula, `ayar.json`'a yaz, güncel ayarı döndür. Yalnız yerel.
5. `http in POST /fb/api/test` gövde `{kanal:'telegram'|'anons', metin?}` → yalnız yerel; `telegram`: "FENERBAHÇE CANLI test mesaji" gönder; `anons`: **yalnız `ayar.sesli` açıksa** kısa metin gönder, kapalıysa `{ok:false, hata:'sesli kapali'}`.
6. `http in POST /fb/api/kurulum` gövde `{telegramToken, telegramSohbet}` → yalnız yerel; dosyalar **yoksa** yazar (`mode 0600`), varsa 409 döner (**bir kez yazılır**); yanıtta değerleri asla geri yansıtma, loglama.
7. `http in POST /fb/api/simule` gövde `{adim: 0..9}` → yalnız yerel; **kuru mod**, ağ yok: `test/simulator.mjs`'in adimlar() dizisinin işlev içine gömülü bir kopyasını (derleyici bunu `test/simulator.mjs`'ten kodlayarak gömsün) `farkla` + `anonsMetni` ile geçirip üreteceği olay tiplerini ve metinleri JSON döner. (Canlıyı etkilemez; durum dosyasına yazmaz.)
8. Her `http in` için bir `http response`; `catch` düğümü yok (işlevler kendi try/catch'ini taşır).
9. Konumlar (`x`,`y`) okunur şekilde düzenli (sütun sütun).

## Metin düzeltmeleri (`src/metin.mjs`, `test/metin.test.mjs`)
- `SONUC_PUAN` anonsunda tarih `toLocaleDateString` yerine İstanbul saatiyle (UTC+3 sabit) söylenecek: "On üç Aralık Pazar günü saat on dokuz" (gün/ay adları Türkçe; `tarihOku(iso)` fonksiyonu yaz, 1–31 sayıları ve saat/dakika sözcükle; dakika 0 ise yalnız saat). Telegram metninde "13 Aralık Pazar 19:00" biçimi.
- `SONUC_PUAN` ligi anons metninde söylesin: örn. "Süper Lig'de Fenerbahçe 24 puanla beşinci sırada" (Avrupa maçında "Şampiyonlar Ligi'nde ... 11. sırada" gibi; sıra sayısı sıra sözcüğüyle: birinci, ikinci...). Liderle fark cümlesi aynı kalsın; sıra 1 ise "lider".
- `HATIRLATMA`: "Fenerbahçe maçına on beş dakika kaldı. <Ev> ile <Dep>." (dakika alanı sayı metni).

## Testler
`test/flow.test.mjs` (Claude yazacak, sen yazma). Sen yalnız `test/metin.test.mjs`'e yukarıdaki metin düzeltmeleri için test ekle. Sonunda `node build-flow.mjs && node --test test/` çalıştır, hepsi geçmeli.
