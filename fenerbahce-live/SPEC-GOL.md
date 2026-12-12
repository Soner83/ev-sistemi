# GOL ANİMASYONU — `ekran/gol.js` (SPEC-GOL)

Görev: tek dosya `fenerbahce-live\ekran\gol.js` yaz. Bağımlılık/CDN yok, ES modülü yok (klasik betik, IIFE), sayfaya `<script src="/fb/gol.js">` ile eklenecek. Türkçe karakterleri doğru yaz (UTF-8, BOM yok). Yalnız bu dosyayı ve `test\gol.test.mjs` dosyasını yaz; başka dosyaya dokunma.

Davranış:
1. Her 2000 ms'de `GET /fb/api/gol` çağır (zaman aşımı 5 sn; hata olursa sessizce geç). Yanıt: `{ "id": null | "anahtar", "yas": <ms, golün üstünden geçen süre>, "skor": "1-0", "ev": "Fenerbahçe", "dep": "Trabzonspor", "oyuncu": "Tadic" }`.
2. `id` yeni (önceki görülenden farklı) ve `yas < 25000` ise animasyonu oynat. Sayfa ilk açıldığında gelen eski `id`'yi yalnız kaydet, oynatma (yas ≥ 25000 ise). Aynı `id` iki kez oynatılmasın. Animasyon sürerken yeni sorgu sonucu yoksay.
3. `window.fbGolOynat({ skor, ev, dep, oyuncu })` genel fonksiyonu dışa aç (elle deneme için); `?golTest=1` adresteyse sayfa açılınca 1 sn sonra örnek veriyle bir kez oynat.
4. Animasyon (Google'ın "top fileye giriyor" animasyonu gibi), tam ekran kaplama (`position:fixed; inset:0; z-index:2147483647; pointer-events:none`), toplam ~9 sn, sonunda 0,6 sn solarak kaybolur ve DOM'dan kaldırılır:
   - Koyu lacivert yarı saydam zemin (#060E24, ~%88) 0,3 sn'de belirir.
   - Ortada SVG kale: beyaz direkler/üst direk, arkasında file ağı (ince beyaz-gri çizgilerden ızgara, hafif perspektif/derinlik hissi). Kale ekranın ~%70 genişliğinde, ortalı; her ekran oranında (tablet yatay/dikey, TV 16:9) taşmadan sığmalı (`viewBox` + `preserveAspectRatio="xMidYMid meet"`).
   - Futbol topu (SVG: beyaz küre, siyah beşgenler) ekranın sol altından yay çizerek kaleye doğru uçar, uçarken küçülür ve döner (~1,2 sn), file ağının ortasına çarpıp girer.
   - Çarpma anında file ağı sallanır: ağ çizgileri/grubu sönümlenen salınım yapar (örn. 1,8 sn boyunca genliği azalan yatay/dikey dalga; CSS keyframes veya SVG transform ile), top ağda hafifçe geri gelip durur.
   - Çarpmadan hemen sonra üstte sarı (#FFD400) kalın "GOOOL!" yazısı büyüyerek (scale pop) belirir, hafif parlama; altında beyaz "Fenerbahçe 1 - 0 Trabzonspor" (skor rakamla, `ev` `skor` `dep`), oyuncu varsa onun altında küçük "Tadic" yazısı (sarı-beyaz). Yazı tipi sistem sans-serif, kalın.
   - Renk teması lacivert/sarı. Titreme/yanıp sönme çok hızlı olmasın (epilepsi güvenliği: saniyede 3'ten fazla parlak flaş yok).
5. Performans: düşük güçlü Android tablet ve TV WebView'ında akıcı olsun: yalnız `transform`/`opacity` animasyonu, ağır filtre/blur yok, SVG öğe sayısı makul (ağ ≤ ~60 çizgi).
6. Gizlilik/güvenlik: `innerHTML`'e kullanıcı verisi koyma; metinleri `textContent` ile yaz.

Test (`test\gol.test.mjs`, node:test, bağımlılıksız): dosyayı `vm` içinde sahte `window/document/fetch/setTimeout` ile çalıştır; şunları doğrula: (a) ilk sorguda eski id oynatmaz, (b) yeni id + yas<25000 oynatır ve kaplama DOM'a eklenip sonunda kaldırılır, (c) aynı id ikinci kez oynamaz, (d) fetch hatasında çökmez, (e) `window.fbGolOynat` vardır, (f) dosyada bozuk Türkçe karakter (Ã, Ä) yok. Testleri `node --test test\` ile çalıştır; hepsi geçmeli (mevcut 82 test bozulmamalı).
