import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ozetle } from '../ozet.mjs';
import { sunucuOlustur } from '../sunucu.mjs';
import { cihazlariOku } from '../../soner-ai/ihost.mjs';
import { yukle } from '../../soner-ai/config.mjs';
import { YANIT } from '../../soner-ai/test/sahte-veri.mjs';

const cagrilar = [];
const sahteFetch = async (url, o = {}) => { cagrilar.push((o.method || 'GET').toUpperCase()); return { ok: true, status: 200, json: async () => YANIT }; };
const kopuk = async () => { throw new Error('ECONNREFUSED'); };
const liste = () => cihazlariOku({ taban: 'http://x', fetchFn: sahteFetch });

test('özet: toplam, katlar, oda kartları, sıcaklık, ışık, çevrimdışı', async () => {
  const o = ozetle(await liste());
  assert.equal(o.toplamCihaz, 13);
  assert.deepEqual(o.katlar, ['Üst Kat', 'Alt Kat']);
  const oturma = o.odalar.find(x => x.ad === 'Oturma Odası');
  assert.equal(oturma.kat, 'Üst Kat'); assert.ok(oturma.sicaklik >= 22.4 && oturma.sicaklik <= 22.5); // iki sensörün ortalaması
  assert.equal(o.odalar.find(x => x.ad === 'Yatak Odası').kat, 'Alt Kat');
  assert.ok(o.acikIsiklar.some(x => x.ad === 'OTURMA O. LAMBA'));
  assert.ok(!o.acikIsiklar.some(x => x.ad.includes('ÇOCUK')));
  assert.equal(o.cevrimdisi.length, 1); assert.equal(o.genel, 'uyari');
  assert.equal(o.toplamCihaz, o.odalar.reduce((a, x) => a + x.cihazSayisi, 0));
});
test('özet: kamera prizi, süpürge, perde aktif sayılmaz', async () => {
  const o = ozetle(await liste());
  const ust = o.odalar.find(x => x.ad === 'Üst Kat Hol');
  const d = ad => ust.cihazlar.find(x => x.ad === ad);
  assert.equal(d('ÜST KAT KAMERA').durum, 'bilinmiyor'); assert.equal(d('ÜST KAT SÜPÜRGE').durum, 'bilinmiyor');
  assert.equal(d('HOL').durum, 'aktif');
  assert.equal(o.odalar.find(x => x.ad === 'Oturma Odası').cihazlar.find(x => x.ad === 'PERDE 1').durum, 'perde');
});
test('özet: ISITMA MODU aktif sayıya girmez', () => {
  const c = [{ ad: 'ISITMA MODU', tur: 'anahtar', cevrimici: true, acik: true, seviye: null, detay: null, yetenekler: ['power'] }];
  const o = ozetle(c); assert.equal(o.aktifCihaz, 0);
  assert.equal(o.odalar.find(x => x.ad === 'Üst Kat Hol').cihazlar[0].durum, 'manuel');
});
async function git(srv, yol, method = 'GET') {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  try { const r = await fetch('http://127.0.0.1:' + srv.address().port + yol, { method }); const t = await r.text(); return { s: r.status, t, j: (() => { try { return JSON.parse(t); } catch { return null; } })(), tip: r.headers.get('content-type') }; } finally { srv.close(); }
}
test('sunucu: arayüz HTML (UTF-8) ve istenen bölümler', async () => {
  const r = await git(sunucuOlustur({ config: yukle({}), fetchFn: sahteFetch }), '/');
  assert.equal(r.s, 200); assert.match(r.tip, /utf-8/);
  for (const k of ['SONER SMART HOME', 'Ana Ekran', '3D Ev', 'Açık ışıklar', 'Çevrimdışı cihazlar', 'SONER AI', 'Üst Kat', 'Alt Kat']) assert.ok(r.t.includes(k), k);
});
test('sunucu: /api/ozet ve /api/soru', async () => {
  const s = () => sunucuOlustur({ config: yukle({}), fetchFn: sahteFetch });
  const o = await git(s(), '/api/ozet'); assert.equal(o.j.baglanti, 'bagli'); assert.equal(o.j.toplamCihaz, 13);
  const q = await git(s(), '/api/soru?q=' + encodeURIComponent('Hangi ışıklar açık?'));
  assert.ok(q.j.cevap.includes('OTURMA O. LAMBA')); assert.equal(q.j.kaynak, 'kural');
  const k = await git(s(), '/api/soru?q=' + encodeURIComponent('Salonu aç.')); assert.equal(k.j.niyet, 'komut_reddedildi');
});
test('sunucu: yalnız GET (POST/PUT/DELETE 405), iHost\'a yalnız GET gider', async () => {
  for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) assert.equal((await git(sunucuOlustur({ config: yukle({}), fetchFn: sahteFetch }), '/api/ozet', m)).s, 405);
  assert.ok(cagrilar.length > 0 && cagrilar.every(m => m === 'GET'));
});
test('sunucu: iHost kopuksa çökmez', async () => {
  const o = await git(sunucuOlustur({ config: yukle({}), fetchFn: kopuk }), '/api/ozet');
  assert.equal(o.s, 200); assert.equal(o.j.baglanti, 'kopuk');
});
test('arayüz kodunda yazma yöntemi veya cihaz komutu yok', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const sunucu = fs.readFileSync(new URL('../sunucu.mjs', import.meta.url), 'utf8');
  for (const yasak of ["method: 'POST'", "method: 'PUT'", 'PATCH', 'DELETE', '/panel/api/devices/']) { assert.ok(!h.includes(yasak), yasak); }
  assert.ok(!sunucu.includes("method: 'POST'") && !sunucu.includes("method: 'PUT'"));
});

// ---- 3D model entegrasyonu ----
const plan = JSON.parse(fs.readFileSync(new URL('../plan.json', import.meta.url), 'utf8'));
const orijinal = JSON.parse(fs.readFileSync(new URL('../../soner-smart-home-web/plan-yeni.json', import.meta.url), 'utf8'));
const oda = (kat, id) => plan.katlar.find(k => k.id === kat).odalar.find(o => o.id === id);

test('3D plan: kat planı orijinal plan-yeni.json ile birebir aynı (kopya bozulmadı)', () => {
  for (const [a, b] of plan.katlar.map((k, i) => [k, orijinal.katlar[i]])) {
    assert.equal(a.izgara.veri, b.izgara.veri); assert.deepEqual(a.kapilar, b.kapilar); assert.deepEqual(a.pencereler, b.pencereler);
    assert.deepEqual(a.odalar.map(o => [o.id, o.x, o.z, o.en, o.boy]), b.odalar.map(o => [o.id, o.x, o.z, o.en, o.boy]));
  }
  assert.deepEqual(plan.cihazlar, orijinal.cihazlar);
});
test('3D plan: iki kat aynı evin parçası (aynı genişlik/koordinat çerçevesi)', () => {
  assert.equal(plan.katlar.length, 2);
  assert.equal(plan.katlar[0].izgara.w, plan.katlar[1].izgara.w); assert.equal(plan.katlar[0].izgara.boyut, plan.katlar[1].izgara.boyut);
});
test('3D yerleşim: Mutfak ve Yemek Odası düzeltilmiş konumda', () => {
  const y = oda('ust', 'yemek'), m = oda('ust', 'mutfak'), o = oda('ust', 'oturma');
  assert.ok(y.x >= o.x + o.en - 0.01 && y.z === 0, 'Yemek Odası oturmanın sağında, üstte');
  assert.ok(m.x === 0 && m.z >= o.z + o.boy - 0.01, 'Mutfak sol altta');
});
test('3D yerleşim: balkon sağ tarafta, merdivenler sağ tarafta', () => {
  const ust = plan.katlar.find(k => k.id === 'ust'), w = ust.izgara.w * ust.izgara.boyut;
  assert.ok(plan.balkon.x >= w - 0.01, 'balkon evin sağ dış kenarında');
  for (const [kat, id] of [['ust', 'ust_merdiven'], ['alt', 'alt_merdiven']]) { const s = oda(kat, id); assert.ok(s.x + s.en / 2 > w / 2, kat + ' merdiveni sağ yarıda'); assert.ok(s.x + s.en >= w - 0.01); }
});
test('3D yerleşim: merdiven–balkon duvarında pencere yok', () => {
  const ust = plan.katlar.find(k => k.id === 'ust'), s = oda('ust', 'ust_merdiven'), b = plan.balkon, sz = ust.izgara.boyut;
  assert.ok(Math.abs(b.x - (s.x + s.en)) < 0.01 && b.z <= s.z + 0.01 && b.z + b.boy >= s.z + s.boy - 0.01, 'balkon merdivene bitişik');
  const ortak = ust.pencereler.filter(p => p.yon === 'd' && p.hat * sz === b.x && p.bas * sz < s.z + s.boy && (p.bas + p.uz) * sz > s.z);
  assert.equal(ortak.length, 0);
});
test('3D: çekirdek orijinal ev3d.js’in kopyası, orijinal değişmedi', () => {
  const orj = fs.readFileSync(new URL('../../soner-smart-home-web/ev3d.js', import.meta.url), 'utf8').split('\n');
  const kopya = fs.readFileSync(new URL('../ev3d-cekirdek.js', import.meta.url), 'utf8');
  assert.ok(kopya.includes('function izgaraKenarlar') && kopya.includes('function katGeometri'));
  assert.ok(orj.some(l => l.includes('export class Ev3D')) && !orj.some(l => l.includes('EvCift')), 'orijinal dosyada bizim sınıf yok');
});
test('3D: sunucu model dosyalarını ve planı verir, cihaz id’leri özette var', async () => {
  const s = () => sunucuOlustur({ config: yukle({}), fetchFn: sahteFetch });
  const js = await git(s(), '/ev3d-cift.js'); assert.equal(js.s, 200); assert.match(js.tip, /javascript/); assert.ok(js.t.includes('class EvCift'));
  assert.equal((await git(s(), '/ev3d-cekirdek.js')).s, 200);
  const p = await git(s(), '/api/plan'); assert.equal(p.j.katlar.length, 2); assert.equal(p.j.cihazlar.length, 40);
  const o = await git(s(), '/api/ozet'); assert.ok(o.j.odalar.every(x => x.cihazlar.every(c => typeof c.id === 'string')));
});
test('3D: arayüz yalnız okur, yazma/komut kodu yok', () => {
  for (const f of ['../ev3d-cift.js', '../ev3d-cekirdek.js']) {
    const k = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
    for (const yasak of ["method: 'POST'", "method: 'PUT'", 'fetch(', 'XMLHttpRequest', '/panel/api']) assert.ok(!k.includes(yasak), f + ' ' + yasak);
  }
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!h.includes("method: 'POST'") && !h.includes("method: 'PUT'"));
});

// ---- 3D tamamlama: konumsuz cihazlar ve balkon ayarı ----
test('plan.json: balkon ayarı kolay bulunur ve ölçü değişmedi (1,4 x 3,3 m)', () => {
  const ham = fs.readFileSync(new URL('../plan.json', import.meta.url), 'utf8');
  assert.ok(ham.indexOf('"balkon"') < ham.indexOf('"katlar"'), 'balkon ayarı dosyanın başında');
  assert.ok(ham.includes('_BALKON_AYARI'));
  assert.deepEqual(plan.balkon, { x: 7.2, z: 6.7, en: 1.4, boy: 3.3 }); assert.equal(plan.balkonKat, 'ust');
});
test('3D: konumsuz cihaza tahmini koordinat verilmez, çelişen plan koordinatı kullanılmaz', () => {
  const h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(h.includes('ODA_ESLE[p0.oda] === o.ad'), 'plan odası = onaylı oda şartı');
  assert.ok(h.includes('odaSeviye.push') && h.includes('odaBilinmiyor.push'));
  assert.ok(!/Math\.random|x: *0\.5/.test(h), 'rastgele/tahmini koordinat yok');
  const c = fs.readFileSync(new URL('../ev3d-cift.js', import.meta.url), 'utf8');
  assert.ok(c.includes('odaCihazlari') && c.includes('tam konumu belli değil'));
  assert.ok(c.includes(".ev3d-oda,.ev3d-kat,.ev3d-grup"), 'eski simge grupları temizlenir');
});
test('oda tablosu: 2026-12-12 güncel eşleştirmeler (yerel kopya)', async () => {
  const { odaAdi, katAdi } = await import('../oda.mjs');
  const oda = ad => odaAdi({ ad });
  for (const ad of ['ANNEM PRİZ', 'TABLET ŞARJİ', 'TABLET İNTERNETİ']) assert.equal(oda(ad), 'Oturma Odası', ad);
  assert.equal(oda('ALT KAT SÜPÜRGE'), 'Yatak Odası'); assert.equal(katAdi('Yatak Odası'), 'Alt Kat');
  for (const ad of ['ALARM KURULU', 'ALARM KUR !', 'ALARM TEST', 'HUB LAMBASI', 'HUB IŞIK SEVİYESİ', 'KUMANDA', 'iHost', 'IHOST', 'SONOFF KAMERASI', 'ISITMA MODU', 'HOL']) assert.equal(oda(ad), 'Üst Kat Hol', ad);
  assert.equal(katAdi('Üst Kat Hol'), 'Üst Kat');
  // dokunulmayanlar
  assert.equal(oda('ÜST KAT SÜPÜRGE'), 'Üst Kat Hol'); assert.equal(oda('KAPI KAMERASI'), 'Üst Kat Hol'); assert.equal(oda('ODA SICAKLIĞI'), 'Oturma Odası'); assert.equal(oda('BANYO'), 'Banyo');
});
test('oda tablosu: kartlar, çekmece verisi ve soru-cevap aynı eşleştirmeyi kullanır', async () => {
  const { cevir } = await import('../../soner-smart-home-web/ihost-baglanti.js');
  const { cevapla } = await import('../soru.mjs');
  const ham = (seri, name, cat, cap = ['power']) => ({ serial_number: seri, name, display_category: cat, state: { power: { powerState: 'on' } }, capabilities: cap.map(c => ({ capability: c })), online: true });
  const c = cevir([ham('A', 'ANNEM PRİZ', 'plug'), ham('B', 'ALT KAT SÜPÜRGE', 'switch'), ham('C', 'TABLET İNTERNETİ', 'switch'), ham('D', 'KUMANDA', 'switch'), ham('E', 'SONOFF KAMERASI', 'plug')]);
  const o = ozetle(c);
  const odaDe = ad => o.odalar.find(x => x.cihazlar.some(d => d.ad === ad)).ad;
  assert.equal(odaDe('ANNEM PRİZ'), 'Oturma Odası'); assert.equal(odaDe('ALT KAT SÜPÜRGE'), 'Yatak Odası'); assert.equal(odaDe('KUMANDA'), 'Üst Kat Hol'); assert.equal(odaDe('SONOFF KAMERASI'), 'Üst Kat Hol');
  assert.ok(!o.odalar.some(x => x.ad === 'Belirsiz'), 'Belirsiz grup kalmadı'); assert.equal(o.belirsizSayisi, 0);
  assert.ok(cevapla('Oturma odasında hangi cihazlar var?', c).cevap.includes('ANNEM PRİZ'));
  assert.ok(cevapla('Yatak odasında hangi cihazlar var?', c).cevap.includes('ALT KAT SÜPÜRGE'));
  assert.ok(cevapla('Holde hangi cihazlar var?', c).cevap.includes('KUMANDA'));
});
