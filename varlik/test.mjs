import KV from './varlik.js'; import assert from 'node:assert/strict';
const M1 = 'AA:BB:CC:00:00:01', M2 = 'AA:BB:CC:00:00:02', dk = 60000, t0 = 1e12;
const L = (...a) => a.map(([mac, aktif]) => ({ mac, aktif })); const gun = 14 * 60;
let r, d;
// --- cihaz listesi ayrıştırma (TP-Link tarzı + tahmin edilmeyen alan adları)
let c = KV.cihazlar([{ physAddress: 'aa-bb-cc-00-00-01', IPAddress: '192.168.1.50', hostName: 'iPhone', active: '1' }, { physAddress: 'AA:BB:CC:00:00:02', hostName: 'x', active: '0' }, { bos: 1 }]);
assert.equal(c.length, 2); assert.deepEqual(c[0], { mac: M1, ad: 'iPhone', ip: '192.168.1.50', aktif: true }); assert.equal(c[1].aktif, false);
c = KV.cihazlar([{ mac_x: 'aabbcc000003', durum: 'on', isim: 'N' }], { aktif: 'durum', ad: 'isim' }); assert.equal(c[0].mac, 'AA:BB:CC:00:00:03'); assert.equal(c[0].ad, 'N');
// --- ilk okuma: evde sayılır, eylem yok
r = KV.karar({ durum: { mod: 'acik' }, telefonlar: [M1], liste: L([M1, true]), simdi: t0, dkGun: gun }); assert.equal(r.eylem, null); assert.equal(r.durum.kimde, 'evde');
d = r.durum;
// --- okunamadı: durum değişmez
r = KV.karar({ durum: d, telefonlar: [M1], liste: null, simdi: t0 + dk, dkGun: gun }); assert.equal(r.eylem, null); assert.equal(r.durum.kimde, 'evde');
// --- 9 dk görünmüyor: çıkış yok; 10 dk: dışarıda sayılır ama otomatik çıkış kapalıyken eylem yok
r = KV.karar({ durum: d, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 5 * dk, dkGun: gun }); assert.equal(r.eylem, null); assert.equal(r.durum.kimde, 'evde');
r = KV.karar({ durum: r.durum, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 9 * dk, dkGun: gun }); assert.equal(r.durum.kimde, 'evde');
r = KV.karar({ durum: r.durum, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 11 * dk, dkGun: gun }); assert.equal(r.eylem, null); assert.equal(r.durum.kimde, 'disarida'); assert.match(r.not, /otomatik Çıkış kapalı/);
const dis = r.durum;
// --- dışarıdayken telefon görünür: GELİŞ (acik), deneme modunda yalnız günlük
r = KV.karar({ durum: dis, telefonlar: [M1], liste: L([M1, true]), simdi: t0 + 60 * dk, dkGun: gun }); assert.equal(r.eylem, 'gelis');
r = KV.karar({ durum: { ...dis, mod: 'kuru' }, telefonlar: [M1], liste: L([M1, true]), simdi: t0 + 60 * dk, dkGun: gun }); assert.equal(r.eylem, null); assert.match(r.not, /DENEME/);
// --- Geliş bekleme süresi: hemen ikinci Geliş olmaz
r = KV.karar({ durum: { ...dis, sonGelis: t0 + 59 * dk }, telefonlar: [M1], liste: L([M1, true]), simdi: t0 + 60 * dk, dkGun: gun }); assert.equal(r.eylem, null);
// --- iki telefon: biri evdeyse dışarıda sayılmaz
d = { mod: 'acik', cikis: true, kimde: 'evde', sonGorulen: t0 };
r = KV.karar({ durum: d, telefonlar: [M1, M2], liste: L([M1, false], [M2, true]), simdi: t0 + 30 * dk, dkGun: gun }); assert.equal(r.eylem, null); assert.equal(r.durum.kimde, 'evde');
// --- otomatik Çıkış: anahtar açık + gündüz + 10 dk → çıkış; kapalı mod/kuru ayrımı
r = KV.karar({ durum: d, telefonlar: [M1, M2], liste: L([M1, false], [M2, false]), simdi: t0 + 11 * dk, dkGun: gun, cikisGelis: null }); assert.equal(r.eylem, 'cikis'); assert.equal(r.durum.kimde, 'disarida'); const cik = r;
r = KV.karar({ durum: { ...d, mod: 'kuru' }, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 11 * dk, dkGun: gun }); assert.equal(r.eylem, null); assert.match(r.not, /DENEME/);
// --- gece: dışarıda kararı yok
r = KV.karar({ durum: d, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 11 * dk, dkGun: 2 * 60 }); assert.equal(r.eylem, null); assert.notEqual(r.durum.kimde, 'disarida');
r = KV.karar({ durum: d, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 11 * dk, dkGun: 23 * 60 + 40 }); assert.notEqual(r.durum.kimde, 'disarida');
// --- gündüz penceresi dışı (22:00) → dışarıda sayılır ama otomatik Çıkış yapılmaz
r = KV.karar({ durum: d, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 11 * dk, dkGun: 22 * 60 }); assert.equal(r.eylem, null); assert.equal(r.durum.kimde, 'disarida');
// --- son 3 saatte Geliş basılmış: Çıkış yok
r = KV.karar({ durum: d, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 11 * dk, dkGun: gun, cikisGelis: { mod: 'gelis', zaman: t0 - 60 * dk } }); assert.equal(r.eylem, null); assert.match(r.not, /Geliş basılmış/);
r = KV.karar({ durum: d, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 11 * dk, dkGun: gun, cikisGelis: { mod: 'gelis', zaman: t0 - 4 * 3600000 } }); assert.equal(r.eylem, 'cikis');
// --- kapalı mod / telefon seçilmemiş
r = KV.karar({ durum: { ...d, mod: 'kapali' }, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 11 * dk, dkGun: gun }); assert.equal(r.eylem, null);
r = KV.karar({ durum: d, telefonlar: [], liste: L([M1, true]), simdi: t0, dkGun: gun }); assert.equal(r.eylem, null);
// --- Çıkış sonrası ikinci çıkış olmaz (kimde zaten disarida)
r = KV.karar({ durum: cik.durum, telefonlar: [M1], liste: L([M1, false]), simdi: t0 + 200 * dk, dkGun: gun }); assert.equal(r.eylem, null);
console.log('hepsi geçti');
