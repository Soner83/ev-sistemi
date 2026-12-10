import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const YK = createRequire(import.meta.url)('./yk.js');
let say = 0; const ok = (c, m) => { assert.ok(c, m); say++; };
const SA = 3600000, t0 = Date.parse('2026-12-10T09:00:00Z');          // 12:00 İstanbul
// bildirim işleme
ok(YK.kayit({}, null, t0).ok === false && YK.kayit({}, { ok: 'evet' }, t0).ok === false && YK.kayit({}, 'x', t0).ok === false, 'geçersiz bildirim');
let r = YK.kayit({}, { ok: true, ad: 'flows-20261210-1200.json', kb: 3012.4, dugum: 352 }, t0);
ok(r.ok && r.durum.sonBasari === t0 && r.durum.kb === 3012 && r.durum.dugum === 352 && r.durum.sonHata === null, 'başarı kaydı');
r = YK.kayit(r.durum, { ok: false, hata: 'Bağlantı\nkurulamadı '.repeat(20) }, t0 + SA);
ok(r.durum.sonBasari === t0 && r.durum.sonDeneme === t0 + SA && r.durum.sonHata.mesaj.length <= 120 && !/\n/.test(r.durum.sonHata.mesaj), 'hata kaydı başarıyı silmez');
r = YK.kayit({}, { ok: true, kb: 'x', ad: 5 }, t0); ok(r.durum.kb === null && r.durum.ad === '5', 'tür temizleme');
// karar: taze yedek
let d = YK.kayit({}, { ok: true }, t0).durum;
let k = YK.karar({ simdi: t0 + 24 * SA, durum: d }); ok(!k.olay && !k.anons && !k.durum.uyari.aktif, '24 sa: sorun yok');
k = YK.karar({ simdi: t0 + 47.9 * SA, durum: d }); ok(!k.olay, '47,9 sa: hâlâ sorun yok');
// 48 sa → uyarı + anons (gündüz)
k = YK.karar({ simdi: t0 + 48 * SA, durum: d }); ok(k.olay && k.olay.ad === 'YEDEK 2 GÜNDÜR ALINAMADI' && !k.olay.duzeldi && /iki|2 gündür/.test(k.anons) && k.durum.uyari.aktif, 'uyarı: ' + JSON.stringify(k.olay) + k.anons);
let d2 = k.durum;
k = YK.karar({ simdi: t0 + 48.5 * SA, durum: d2 }); ok(!k.olay && !k.anons, 'tekrar uyarmaz');
k = YK.karar({ simdi: t0 + 72 * SA, durum: d2 }); ok(k.olay && k.olay.ad === 'YEDEK 3 GÜNDÜR ALINAMADI' && !k.anons, 'ertesi gün bir satır daha, anons yok');
// gece başlayan uyarı: anons sabaha kalır
const gece = t0 + 48 * SA + 10 * SA;                                  // 22:00 → saat 22 (<23) anons verir; 02:00 verir mi?
k = YK.karar({ simdi: t0 + 48 * SA + 14 * SA, durum: d }); ok(k.olay && !k.anons && k.durum.uyari.anonsBekliyor, '02:00: uyarı yazılır, anons bekler: ' + YK.saat(t0 + 62 * SA));
k = YK.karar({ simdi: t0 + 48 * SA + 20 * SA, durum: k.durum }); ok(k.anons && !k.olay && !k.durum.uyari.anonsBekliyor, '08:00: anons söylenir, sonra susar');
k = YK.karar({ simdi: t0 + 48 * SA + 21 * SA, durum: k.durum }); ok(!k.anons, 'anons bir kez');
// düzelme
let dd = YK.kayit(d2, { ok: true }, t0 + 80 * SA).durum;
k = YK.karar({ simdi: t0 + 80 * SA + 1000, durum: dd }); ok(k.olay && k.olay.duzeldi && k.olay.ad === 'YEDEK tekrar alınıyor' && !k.durum.uyari.aktif, 'düzeldi');
k = YK.karar({ simdi: t0 + 81 * SA, durum: k.durum }); ok(!k.olay, 'düzeldi bir kez');
// histerezis: uyarı aktifken yaş 36–48 arasında ise düzelmiş sayılmaz
let aktif = YK.karar({ simdi: t0 + 50 * SA, durum: d }).durum;
k = YK.karar({ simdi: t0 + 50 * SA, durum: YK.kayit(aktif, { ok: true }, t0 + 5 * SA).durum }); ok(k.durum.uyari.aktif && !k.olay, 'yaş 45 sa: düzelmedi');
// hiç bildirim gelmedi
let b = YK.karar({ simdi: t0, durum: {} }); ok(b.durum.kurulum === t0 && !b.olay, 'ilk tik kurulum zamanını yazar');
b = YK.karar({ simdi: t0 + 71 * SA, durum: b.durum }); ok(!b.olay, '71 sa: bekler');
b = YK.karar({ simdi: t0 + 72 * SA, durum: b.durum }); ok(b.olay && b.olay.ad === 'YEDEK BİLDİRİMİ HİÇ GELMEDİ' && /hiç gelmedi/.test(b.anons), 'hiç gelmedi uyarısı');
b = YK.karar({ simdi: t0 + 100 * SA, durum: b.durum }); ok(!b.olay, 'hiç-gelmedi günlük tekrar etmez');
b = YK.karar({ simdi: t0 + 101 * SA, durum: YK.kayit(b.durum, { ok: true }, t0 + 101 * SA).durum }); ok(b.olay && b.olay.duzeldi, 'ilk bildirim gelince düzelir');
// başarısız denemeler tek başına uyarı üretmez (48 sa kuralı)
let f = YK.kayit(d, { ok: false, hata: 'x' }, t0 + 24 * SA).durum; k = YK.karar({ simdi: t0 + 25 * SA, durum: f }); ok(!k.olay, 'tek hata uyarı değil');
// girdi değişmez
const girdi = { simdi: t0 + 48 * SA, durum: d }, kopya = JSON.stringify(girdi); YK.karar(girdi); ok(JSON.stringify(girdi) === kopya, 'girdi değişmedi');
console.log('hepsi geçti (' + say + ' kontrol)');
