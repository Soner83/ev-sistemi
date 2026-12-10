import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const OG = createRequire(import.meta.url)('./og.js');
let say = 0; const ok = (c, m) => { assert.ok(c, m); say++; };
const T = (s) => Date.parse(s);                              // UTC; İstanbul = +3
// zaman
let i = OG.ist(T('2026-12-10T05:30:00Z')); ok(i.tarih === '2026-12-10' && i.ay === 12 && i.gun === 10 && i.dk === 510 && i.yil === 2026, 'ist');
ok(OG.ist(T('2026-12-31T21:30:00Z')).tarih === '2027-01-01', 'gece yarısı sonrası yeni gün');
ok(OG.artik(2024) && !OG.artik(2026) && !OG.artik(1900) && OG.artik(2000), 'artık yıl');
ok(OG.dk('8:30') === 510 && Number.isNaN(OG.dk('24:00')) && Number.isNaN(OG.dk('x')), 'dk');
// doğrulama
let r = OG.temizle([{ ad: 'Ayşe', tur: 'dogumgunu', ay: 3, gun: 14, yil: 1990, saat: '9:05', mesaj: ' Çok  yaşa ', isik: true }]);
ok(r.ok && r.liste[0].saat === '09:05' && r.liste[0].yil === 1990 && r.liste[0].mesaj === 'Çok yaşa' && r.liste[0].isik === true && r.liste[0].id, 'geçerli: ' + JSON.stringify(r.liste));
r = OG.temizle([{ ad: 'Evlilik yıl dönümü', tur: 'x', ay: 6, gun: 1 }]); ok(r.ok && r.liste[0].tur === 'ozel' && r.liste[0].saat === '08:30' && r.liste[0].yil === null && r.liste[0].isik === false, 'varsayılanlar');
for (const k of [{ ad: '', ay: 1, gun: 1 }, { ad: '<b>', ay: 1, gun: 1 }, { ad: 'A', ay: 13, gun: 1 }, { ad: 'A', ay: 4, gun: 31 }, { ad: 'A', ay: 2, gun: 30 }, { ad: 'A', ay: 1.5, gun: 1 }, { ad: 'A', ay: 1, gun: 1, yil: 1800 }, { ad: 'A', ay: 1, gun: 1, saat: '22:00' }, { ad: 'A', ay: 1, gun: 1, saat: '99:99' }, { ad: 'x'.repeat(41), ay: 1, gun: 1 }]) ok(OG.temizle([k]).ok === false, 'reddedilmeli: ' + JSON.stringify(k));
ok(OG.temizle([{ ad: 'Artık', ay: 2, gun: 29 }]).ok, '29 Şubat kabul');
ok(OG.temizle(new Array(21).fill({ ad: 'A', ay: 1, gun: 1 })).ok === false && OG.temizle('x').ok === false, 'sınır/biçim');
r = OG.temizle([{ id: 'a', ad: 'A', ay: 1, gun: 1 }, { id: 'a', ad: 'B', ay: 1, gun: 2 }]); ok(r.liste[0].id === 'a' && r.liste[1].id !== 'a', 'yinelenen id yenilenir');
ok(OG.temizle([{ ad: 'Ayşe', ay: 1, gun: 1, saat: '21:59' }]).ok, '21:59 kabul');
// bugünkü
const L = OG.temizle([{ id: 'a', ad: 'Ayşe', tur: 'dogumgunu', ay: 12, gun: 10, yil: 1993 }, { id: 'b', ad: 'Evlilik yıl dönümü', tur: 'yildonumu', ay: 12, gun: 11, yil: 2014 }, { id: 'c', ad: 'Artık', tur: 'dogumgunu', ay: 2, gun: 29, yil: 2000 }]).liste;
ok(OG.bugunku(L, OG.ist(T('2026-12-10T10:00:00Z'))).map(x => x.id).join() === 'a', 'bugün a');
ok(OG.bugunku(L, OG.ist(T('2026-02-28T10:00:00Z'))).map(x => x.id).join() === 'c', 'artık değil: 28 Şubat');
ok(OG.bugunku(L, OG.ist(T('2024-02-28T10:00:00Z'))).length === 0 && OG.bugunku(L, OG.ist(T('2024-02-29T10:00:00Z'))).length === 1, 'artık yıl: yalnız 29 Şubat');
// metinler
const ist10 = OG.ist(T('2026-12-10T05:30:00Z')), ist15 = OG.ist(T('2026-12-10T12:30:00Z'));
ok(OG.metin(L[0], ist10) === 'Günaydın! Bugün Ayşe için çok özel bir gün. Ayşe bugün 33 yaşına giriyor! Nice mutlu yıllara!', OG.metin(L[0], ist10));
ok(OG.metin({ ad: 'Ali', tur: 'dogumgunu', yil: null }, ist15) === 'Merhaba! Bugün Ali için çok özel bir gün: doğum günü! Nice mutlu yıllara!', 'yaşsız');
ok(OG.metin(L[1], OG.ist(T('2026-12-11T05:30:00Z'))) === 'Günaydın! Bugün Evlilik yıl dönümü! 12. yıl kutlu olsun!', 'yıl dönümü');
ok(OG.metin({ ad: 'Bayram', tur: 'ozel' }, ist10) === 'Günaydın! Bugün Bayram! Kutlu olsun!' && OG.metin({ ad: 'Bayram', tur: 'yildonumu' }, ist10) === 'Günaydın! Bugün Bayram! Nice yıllara!', 'özel/yıl yok');
ok(OG.metin({ ad: 'Ali', tur: 'dogumgunu', mesaj: 'Seni çok seviyoruz Ali!' }, ist10) === 'Günaydın! Seni çok seviyoruz Ali!', 'özel mesaj');
ok(OG.metin({ ad: 'A', tur: 'ozel', mesaj: 'uzun metin '.repeat(30) }, ist10).length <= 180, '180 sınırı');
ok(!/ 0 yaşına|-/.test(OG.metin({ ad: 'Ali', tur: 'dogumgunu', yil: 2026 }, ist10)), 'doğum yılı bu yıl: yaş yazılmaz');
ok(!/yaşına/.test(OG.metin({ ad: 'Ali', tur: 'dogumgunu', yil: 1800 }, ist10)), 'saçma yaş yazılmaz');
// karar
const gir = (p) => Object.assign({ simdi: T('2026-12-10T05:00:00Z'), gunler: L, durum: {}, aktif: true }, p);      // 08:00 İst
let k = OG.karar(gir({})); ok(k.gonder.length === 0, '08:00 < 08:30: henüz değil');
k = OG.karar(gir({ simdi: T('2026-12-10T05:30:00Z') })); ok(k.gonder.length === 1 && k.gonder[0].id === 'a' && k.durum.yapildi.a === '2026-12-10', '08:30: gönder');
let k2 = OG.karar(gir({ simdi: T('2026-12-10T06:00:00Z'), durum: k.durum })); ok(k2.gonder.length === 0, 'bir kez');
k2 = OG.karar(gir({ simdi: T('2026-12-10T14:00:00Z') })); ok(k2.gonder.length === 1 && /Merhaba/.test(k2.gonder[0].metin), 'geç kalındıysa gün içinde yine gönderir (17:00)');
k2 = OG.karar(gir({ simdi: T('2026-12-10T19:00:00Z') })); ok(k2.gonder.length === 0, '22:00 sonrası gönderilmez');
k2 = OG.karar(gir({ simdi: T('2026-12-10T05:30:00Z'), aktif: false })); ok(k2.gonder.length === 0, 'kapalıyken gönderilmez');
k2 = OG.karar(gir({ simdi: T('2026-12-11T05:30:00Z'), durum: k.durum })); ok(k2.gonder.length === 1 && k2.gonder[0].id === 'b' && !k2.durum.yapildi.a, 'ertesi gün: başka olay, eski kayıt temizlendi');
const ikili = OG.karar(gir({ simdi: T('2026-12-10T05:30:00Z'), gunler: OG.temizle([{ id: 'x', ad: 'A', ay: 12, gun: 10, saat: '8:30', isik: true }, { id: 'y', ad: 'B', ay: 12, gun: 10, saat: '9:30' }]).liste })); ok(ikili.gonder.length === 1 && ikili.gonder[0].isik === true, 'saati gelmeyen beklenir');
const girdi = gir({ simdi: T('2026-12-10T05:30:00Z') }), kopya = JSON.stringify(girdi); OG.karar(girdi); ok(JSON.stringify(girdi) === kopya, 'girdi değişmedi');
console.log('hepsi geçti (' + say + ' kontrol)');
