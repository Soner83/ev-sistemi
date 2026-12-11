# SONER AI (Aşama 2 — salt okunur)
Evin durumunu okur, Türkçe soruları cevaplar. **Cihaza komut göndermez**; iHost'a yalnız GET atar.
- Çalıştır: `node soner-ai/sunucu.mjs` → `http://127.0.0.1:8787/soru?q=Hangi ışıklar açık?`
- Uç noktalar: `/saglik`, `/durum`, `/soru?q=`
- Ortam değişkenleri: `SONER_IHOST_TABAN`, `SONER_AI_PORT`, `SONER_AI_API_KEY`, `SONER_AI_BASE_URL`, `SONER_AI_MODEL` (varsayılan yok → AI kapalı), `SONER_AI_GUNLUK_LIMIT` (50), `SONER_AI_VERI_DIZINI`
- AI kapalı ya da koparsa kural tabanlı cevap döner. Kullanım sayacı ve hata kaydı `veri/` altında.
- Test: `node --test soner-ai/test/test.mjs`
