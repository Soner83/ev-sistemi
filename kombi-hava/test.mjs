import KH from './mantik.js'; import assert from 'node:assert/strict';
const H = 3600000, t0 = 1e12; const T = (hedef, o = {}) => ({ kontrol: true, secenek: 'home', hedef, ...o });
const run = (g) => KH.karar({ simdi: t0, ...g });
let r;
// bantlar + histerezis
assert.equal(KH.bant(-3, null), 0); assert.equal(KH.bant(3, null), 1); assert.equal(KH.bant(8, null), 2); assert.equal(KH.bant(14, null), 3); assert.equal(KH.bant(20, null), 4);
assert.equal(KH.bant(5.5, 1), 1, '5,5 ısınırken hâlâ soğuk'); assert.equal(KH.bant(6.2, 1), 2);
assert.equal(KH.bant(4.5, 2), 2, 'soğurken hemen değişmez'); assert.equal(KH.bant(3.9, 2), 1);
// deneme: yazmaz
r = run({ dis: -2, termo: T(22), durum: { mod: 'kuru' } }); assert.equal(r.yaz, null); assert.match(r.not, /DENEME.*22° → 23°/);
// kapalı: hiçbir şey
r = run({ dis: -2, termo: T(22), durum: { mod: 'kapali' } }); assert.equal(r.yaz, null);
// açık: yazar, tabanı hatırlar
r = run({ dis: -2, termo: T(22), durum: { mod: 'acik' } }); assert.equal(r.yaz, 23); assert.equal(r.durum.taban, 22); assert.equal(r.durum.uygulanan, 23);
// yazdıktan sonra aynı değer görülünce ek işlem yok
let d = r.durum; r = run({ dis: -2, termo: T(23), durum: d, simdi: t0 + 11 * 60000 }); assert.equal(r.yaz, null); assert.match(r.not, /uygun/);
// 60 dk kuralı: hava ılınınca hemen değil
r = run({ dis: 14, termo: T(23), durum: d, simdi: t0 + 20 * 60000 }); assert.equal(r.yaz, null); assert.match(r.not, /60 dk/);
// 60 dk sonra: ılık (−0,5): taban 22 → 21,5
r = run({ dis: 14, termo: T(23), durum: d, simdi: t0 + 61 * 60000 }); assert.equal(r.yaz, 21.5);
// ılıman (0): tabana dönüş, ofset biter
let d2 = { ...d, bant: 2 }; r = run({ dis: 8, termo: T(23), durum: d2, simdi: t0 + 2 * H }); assert.equal(r.yaz, 22); assert.equal(r.durum.uygulanan, null); assert.equal(r.durum.taban, null);
// elle değişiklik: 3 saat bekler, sonra yeni taban
r = run({ dis: -2, termo: T(21), durum: d, simdi: t0 + 2 * H }); assert.equal(r.yaz, null); assert.match(r.not, /elle/);
let d3 = r.durum; r = run({ dis: -2, termo: T(21), durum: d3, simdi: t0 + 3 * H }); assert.match(r.not, /beklemede/);
r = run({ dis: -2, termo: T(21), durum: d3, simdi: t0 + 5.1 * H }); assert.equal(r.yaz, 22, 'yeni taban 21 + 1'); assert.equal(r.durum.taban, 21);
// Ev modunda değil / kontrol kapalı / frozen: dokunmaz
for (const tt of [T(22, { secenek: 'sleep' }), T(5, { secenek: 'frozen' }), T(22, { kontrol: false })]) { r = run({ dis: -2, termo: tt, durum: { mod: 'acik' } }); assert.equal(r.yaz, null); }
// sınırlar: taban 24 + 1 → 24 (üst sınır); taban 25 (aralık dışı) → dokunma
r = run({ dis: -2, termo: T(24), durum: { mod: 'acik' } }); assert.equal(r.yaz, null);
r = run({ dis: -2, termo: T(25), durum: { mod: 'acik' } }); assert.equal(r.yaz, null);
r = run({ dis: 20, termo: T(18), durum: { mod: 'acik' } }); assert.equal(r.yaz, null, '18 − 1 = 17 → sınır 18, zaten 18');
// kapatma: kendi ofsetimizi geri alır; Ev modunda değilse bekler
r = run({ dis: 8, termo: T(23), durum: { ...d, mod: 'kapali' } }); assert.equal(r.yaz, 22);
r = run({ dis: 8, termo: T(5, { secenek: 'frozen' }), durum: { ...d, mod: 'kapali' } }); assert.equal(r.yaz, null); assert.equal(r.durum.uygulanan, 23, 'durum korunur');
// hava yok / termostat yok
assert.equal(run({ dis: null, termo: T(22), durum: { mod: 'acik' } }).yaz, null); assert.equal(run({ dis: 3, termo: null, durum: { mod: 'acik' } }).yaz, null);
// başka otomasyon (Kombi Öğren ön ısıtması) Ev derecesini geçici değiştirdiyse hiçbir şey yapmaz, elle değişiklik de sanmaz
r = run({ dis: -2, termo: T(22), durum: { mod: 'acik' }, baskin: true }); assert.equal(r.yaz, null); assert.match(r.not, /ön ısıtma/);
r = run({ dis: 8, termo: T(25), durum: { ...d, mod: 'acik' }, baskin: true }); assert.equal(r.yaz, null); assert.equal(r.durum.uygulanan, d.uygulanan, 'durum bozulmaz'); assert.ok(!r.durum.duraklatBitis, 'duraklatma tetiklenmez');
console.log('hepsi geçti');
