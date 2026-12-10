import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const KO = createRequire(import.meta.url)('./ogren.js');
const T = (s) => Date.parse(s);              // UTC; İstanbul = +3
let say = 0; const ok = (c, m) => { assert.ok(c, m); say++; };

// zaman: 2026-12-14 Pazartesi 18:30 İstanbul = 15:30Z
const pzt1830 = T('2026-12-14T15:30:00Z');
let i = KO.ist(pzt1830); ok(i.tarih === '2026-12-14' && i.gun === 1 && i.dk === 18 * 60 + 30, 'ist pazartesi');
ok(KO.ist(T('2026-12-13T20:59:00Z')).gun === 7 && KO.ist(T('2026-12-13T21:00:00Z')).gun === 1, 'gece yarısı sınırı (Pazar→Pazartesi 00:00)');
ok(KO.ms('2026-12-14', 18 * 60 + 30) === pzt1830 && KO.hhmm(pzt1830) === '18:30', 'ms/hhmm');
ok(KO.dk('7:05') === 425 && Number.isNaN(KO.dk('25x')), 'dk');

// koşu algılama: 30 dk boyunca 5 dk'da bir örnek, 19.0 → 20.2 (2.4 °C/sa)
let d = {}, kos = [];
const ornek = (dk, oda, kombi, dis = 2) => { const r = KO.ornekIsle(d, { zaman: T('2026-12-10T10:00:00Z') + dk * 60000, oda, kombi, dis }); d = r.durum; if (r.kosu) kos.push(r.kosu); };
for (let k = 0; k <= 6; k++) ornek(k * 5, 19 + k * 0.2, true);
ok(kos.length === 0 && d.kosu, 'koşu sürüyor');
ornek(35, 20.3, false);
ok(kos.length === 1 && d.kosu == null, 'koşu bitti');
ok(kos[0].dk === 30 && Math.abs(kos[0].fark - 1.2) < 0.01 && Math.abs(kos[0].hiz - 2.4) < 0.01 && kos[0].dis === 2, 'koşu ölçümü: ' + JSON.stringify(kos[0]));
// çok kısa / küçük artışlı koşu sayılmaz
d = {}; kos = []; ornek(0, 20, true); ornek(5, 20.1, true); ornek(10, 20.1, false); ok(kos.length === 0, 'kısa koşu atlandı');
d = {}; kos = []; for (let k = 0; k <= 6; k++) ornek(k * 5, 20 + k * 0.02, true); ornek(35, 20.1, false); ok(kos.length === 0, 'küçük artış atlandı');
// örnekler arası boşluk (>12 dk): koşu kapanır, yenisi başlar
d = {}; kos = []; for (let k = 0; k <= 5; k++) ornek(k * 5, 19 + k * 0.2, true); ornek(60, 21, true);
ok(kos.length === 1 && d.kosu && d.kosu.oda0 === 21, 'boşlukta koşu kesildi');
// okuma hatası (oda yok) koşuyu kapatır
d = {}; kos = []; for (let k = 0; k <= 5; k++) ornek(k * 5, 19 + k * 0.2, true); ornek(30, null, true); ok(kos.length === 1, 'okuma hatası koşuyu kapattı');
// saçma hız (sensör sıçraması) atılır
d = {}; kos = []; ornek(0, 15, true); ornek(5, 21, true); ornek(25, 22, true); ornek(30, 22, false); ok(kos.length === 0, 'saçma hız atıldı');

// hız seçimi
const K = (hiz, dis) => ({ hiz, dis, t: 0, dk: 30, fark: 1 });
let h = KO.hiz([], 2); ok(h.hiz === 1.2 && /varsayılan/.test(h.kaynak) && h.n === 0, 'varsayılan');
h = KO.hiz([K(2, 1), K(3, 1)], 1); ok(/varsayılan/.test(h.kaynak), '2 koşu yetmez');
h = KO.hiz([K(1.0, 1), K(1.4, 2), K(1.2, 0), K(3, 12)], 1); ok(h.hiz === 1.2 && /çok soğuk/.test(h.kaynak) && h.n === 3, 'bant medyanı: ' + JSON.stringify(h));
h = KO.hiz([K(1.0, 1), K(1.4, 2), K(1.2, 0), K(3, 12)], 6); ok(/genel/.test(h.kaynak) && h.n === 4 && h.hiz === 1.3, 'bantta az → genel medyan: ' + JSON.stringify(h));
h = KO.hiz([K(1.0, 1), K(1.4, 2), K(1.2, 0)], null); ok(/genel/.test(h.kaynak), 'dış hava yoksa genel');
const bn = KO.bantlar([K(1, 1), K(2, 5), K(2.4, 5), K(3, 20)]); ok(bn[0].n === 1 && bn[1].n === 2 && bn[1].hiz === 2.2 && bn[2].hiz === 3, 'bantlar');
ok(KO.bantNo(3) === 1 && KO.bantNo(2.99) === 0 && KO.bantNo(9) === 2 && KO.bantNo(null) === -1, 'bant sınırları');

// süre
ok(KO.sure(20, 22, 2) === Math.round(2 / 2 * 60 * 1.15 + 10), 'süre 2°C @2°/sa = ' + KO.sure(20, 22, 2));
ok(KO.sure(21.95, 22, 2) === 0 && KO.sure(23, 22, 2) === 0, 'gerek yok');
ok(KO.sure(10, 22, 0.5) === 180, '180 dk üst sınır');

// program doğrulama
let r = KO.programTemizle([{ gunler: [1, 2, 3, 4, 5], saat: '18:30', bitis: '23:00', derece: 22 }]);
ok(r.ok && r.liste[0].derece === 22 && r.liste[0].acik === true && r.liste[0].id, 'geçerli program');
ok(KO.programTemizle([{ gunler: [], saat: '18:30', bitis: '23:00', derece: 22 }]).ok === false, 'gün yok');
ok(KO.programTemizle([{ gunler: [1], saat: '18:30', bitis: '18:30', derece: 22 }]).ok === false, 'bitiş = başlangıç');
ok(KO.programTemizle([{ gunler: [1], saat: '22:30', bitis: '01:00', derece: 22 }]).ok === false, 'gece yarısını geçemez');
ok(KO.programTemizle([{ gunler: [1], saat: '18:30', bitis: '23:00', derece: 30 }]).ok === false, 'derece fazla');
ok(KO.programTemizle([{ gunler: [1], saat: '18:30', bitis: '23:00', derece: 10 }]).ok === false, 'derece az');
ok(KO.programTemizle(new Array(7).fill({ gunler: [1], saat: '08:00', bitis: '09:00', derece: 21 })).ok === false, '7 program fazla');
r = KO.programTemizle([{ id: 'a', ad: '<b>x</b>\n', gunler: [7, 1, 1, 9], saat: '6:05', bitis: '07:00', derece: 21.3, acik: false }]);
ok(r.ok && r.liste[0].ad === 'bx/b' && r.liste[0].gunler.join() === '1,7' && r.liste[0].saat === '06:05' && r.liste[0].derece === 21.5 && r.liste[0].acik === false, 'temizleme: ' + JSON.stringify(r.liste));
r = KO.programTemizle([{ id: 'a', gunler: [1], saat: '08:00', bitis: '09:00', derece: 21 }, { id: 'a', gunler: [1], saat: '10:00', bitis: '11:00', derece: 21 }]);
ok(r.liste[0].id === 'a' && r.liste[1].id !== 'a', 'yinelenen id yenilenir');

// ---- karar ----
const PROG = [{ id: 'aksam', ad: 'Akşam', gunler: [1, 2, 3, 4, 5], saat: '18:30', bitis: '23:00', derece: 22, acik: true }];
const KOS = [K(1.2, 1), K(1.2, 2), K(1.2, 0)];            // çok soğuk bantta 1.2 °/sa
const termo = (o) => Object.assign({ kontrol: true, secenek: 'home', hedef: 20, sicaklik: 19.5 }, o);
const gir = (p) => Object.assign({ simdi: pzt1830, termo: termo(), programlar: PROG, durum: { mod: 'acik' }, dis: 1, kosular: KOS }, p);
// oda 19.5 → 22: fark 2.5, süre = 2.5/1.2*60*1.15+10 = 153.75 → 154 dk; başlangıç 15:56 İst
const gerek = KO.sure(19.5, 22, 1.2); ok(gerek === 154, 'gerek ' + gerek);
const basla = pzt1830 - gerek * 60000;
let k = KO.karar(gir({ simdi: basla - 60000 })); ok(k.yaz == null && /^bekliyor: «Akşam» 18:30/.test(k.not), 'erken: ' + k.not);
k = KO.karar(gir({ simdi: basla })); ok(k.yaz === 22 && /ÖN ISITMA BAŞLADI/.test(k.not) && k.durum.onisitma.onceki === 20 && k.durum.onisitma.bitis === KO.ms('2026-12-14', 23 * 60) && k.durum.yapildi.aksam === '2026-12-14', 'başlar: ' + k.not);
const baslamis = k.durum;
// Deneme: yazmaz, günde bir kez yapardı der
k = KO.karar(gir({ simdi: basla, durum: { mod: 'kuru' } })); ok(k.yaz == null && /DENEME — yapardı/.test(k.not) && k.durum.denendi.aksam === '2026-12-14' && !k.durum.onisitma, 'deneme: ' + k.not);
k = KO.karar(gir({ simdi: basla + 300000, durum: k.durum })); ok(/bugün için başka program yok/.test(k.not), 'deneme günde bir kez');
// Kapalı
k = KO.karar(gir({ simdi: basla, durum: { mod: 'kapali' } })); ok(k.yaz == null && k.not === 'kapalı', 'kapalı');
// hafta sonu
k = KO.karar(gir({ simdi: T('2026-12-12T15:30:00Z') - 4 * 3600000 })); ok(k.yaz == null && /bugün için başka program yok/.test(k.not), 'cumartesi program yok');
// program saati geçtikten sonra (bitişe kadar) hâlâ geç başlar
k = KO.karar(gir({ simdi: pzt1830 + 20 * 60000 })); ok(k.yaz === 22 && /ÖN ISITMA/.test(k.not), 'geç kalındıysa hemen başlar');
// bitişten sonra başlamaz
k = KO.karar(gir({ simdi: KO.ms('2026-12-14', 23 * 60 + 5) })); ok(k.yaz == null, 'bitişten sonra başlamaz');
// oda zaten sıcak / hedef zaten yüksek
k = KO.karar(gir({ simdi: pzt1830, termo: termo({ sicaklik: 21.9 }) })); ok(k.yaz == null && /oda zaten/.test(k.not) && k.durum.yapildi.aksam, 'oda zaten sıcak');
k = KO.karar(gir({ simdi: pzt1830 - 3600000, termo: termo({ hedef: 22, sicaklik: 20.5 }) })); ok(k.yaz == null && /hedef zaten|bekliyor/.test(k.not), 'hedef zaten yüksek: ' + k.not);
// Ev modunda değil → dokunmaz, işaretlemez (sonra tekrar dener)
k = KO.karar(gir({ simdi: basla, termo: termo({ secenek: 'sleep' }) })); ok(k.yaz == null && /Ev modunda değil/.test(k.not) && !k.durum.yapildi.aksam, 'sleep modunda dokunmaz');
k = KO.karar(gir({ simdi: basla, termo: termo({ kontrol: false }) })); ok(k.yaz == null && /kontrol kapalı/.test(k.not), 'kontrol kapalı');
k = KO.karar(gir({ simdi: basla, termo: null })); ok(k.yaz == null && /okunamadı/.test(k.not), 'termostat yok');
k = KO.karar(gir({ simdi: basla, termo: termo({ sicaklik: undefined }) })); ok(k.yaz == null && /oda sıcaklığı okunamadı/.test(k.not), 'oda yok');
// kapalı program atlanır
k = KO.karar(gir({ simdi: basla, programlar: [Object.assign({}, PROG[0], { acik: false })] })); ok(k.yaz == null && /program yok/.test(k.not), 'kapalı program');

// süren ön ısıtma
k = KO.karar(gir({ simdi: basla + 600000, durum: baslamis, termo: termo({ hedef: 22 }) })); ok(k.yaz == null && /sürüyor: 22° · 23:00/.test(k.not) && k.durum.onisitma, 'sürüyor: ' + k.not);
k = KO.karar(gir({ simdi: basla + 600000, durum: baslamis, termo: termo({ hedef: 21 }) })); ok(k.yaz == null && /elle değişiklik/.test(k.not) && !k.durum.onisitma, 'elle değişiklik → bırak, geri yazma');
k = KO.karar(gir({ simdi: basla + 600000, durum: baslamis, termo: termo({ secenek: 'sleep', hedef: 18 }) })); ok(k.yaz == null && k.durum.onisitma, 'mod değişti: bekler, bırakmaz');
// bitiş: geri yaz
const bit = KO.ms('2026-12-14', 23 * 60);
k = KO.karar(gir({ simdi: bit, durum: baslamis, termo: termo({ hedef: 22 }) })); ok(k.yaz === 20 && !k.durum.onisitma && /geri yazıldı/.test(k.not), 'bitiş geri yazar: ' + k.not);
k = KO.karar(gir({ simdi: bit, durum: baslamis, termo: termo({ hedef: 21 }) })); ok(k.yaz == null && !k.durum.onisitma && /dokunulmadı/.test(k.not), 'bitişte elle değişmiş: dokunma');
k = KO.karar(gir({ simdi: bit, durum: baslamis, termo: termo({ secenek: 'sleep', hedef: 19 }) })); ok(k.yaz == null && k.durum.onisitma && /geri yazılacak/.test(k.not), 'bitişte Ev modunda değil: bekler');
k = KO.karar(gir({ simdi: bit + 5 * 3600000, durum: k.durum, termo: termo({ hedef: 22 }) })); ok(k.yaz === 20 && !k.durum.onisitma, 'Ev moduna dönünce geri yazılır');
k = KO.karar(gir({ simdi: bit + 80 * 3600000, durum: baslamis, termo: termo({ secenek: 'sleep' }) })); ok(k.yaz == null && !k.durum.onisitma && /çok eski/.test(k.not), '72 saatten eski kayıt bırakılır');
// mod kapatılınca süren ön ısıtma hemen geri alınır
k = KO.karar(gir({ simdi: basla + 600000, durum: Object.assign({}, baslamis, { mod: 'kapali' }), termo: termo({ hedef: 22 }) })); ok(k.yaz === 20 && !k.durum.onisitma, 'kapatınca geri alır');
k = KO.karar(gir({ simdi: basla + 600000, durum: Object.assign({}, baslamis, { mod: 'kuru' }), termo: termo({ hedef: 22 }) })); ok(k.yaz === 20, 'deneme moduna alınca da geri alır');
// aynı gün ikinci kez başlamaz (başlayıp bittikten sonra)
const sonra = KO.karar(gir({ simdi: bit - 1000, durum: baslamis, termo: termo({ hedef: 22 }) })).durum;
k = KO.karar(gir({ simdi: bit + 60000, durum: Object.assign({}, sonra, { onisitma: null }) })); ok(k.yaz == null, 'aynı gün tekrar başlamaz');
// ertesi gün yeniden
k = KO.karar(gir({ simdi: basla + 86400000, durum: Object.assign({}, sonra, { onisitma: null }) })); ok(k.yaz === 22, 'ertesi gün yeniden başlar');
// girdi değişmez
const girdi = gir({ simdi: basla }); const kopya = JSON.stringify(girdi); KO.karar(girdi); ok(JSON.stringify(girdi) === kopya, 'girdi değişmedi');
console.log('hepsi geçti (' + say + ' kontrol)');
