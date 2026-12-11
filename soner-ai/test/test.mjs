import test from 'node:test';
import assert from 'node:assert/strict';
import { cihazlariOku } from '../ihost.mjs';
import { odaAdi, katAdi } from '../oda.mjs';
import { cevapla } from '../soru.mjs';
import { aiOlustur } from '../ai.mjs';
import { sunucuOlustur } from '../sunucu.mjs';
import { yukle } from '../config.mjs';
import { YANIT } from './sahte-veri.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

const cagrilar = [];
const sahteFetch = async (url, o = {}) => { cagrilar.push({ url: String(url), method: (o.method || 'GET').toUpperCase() }); return { ok: true, status: 200, json: async () => YANIT }; };
const kopukFetch = async () => { throw new Error('ECONNREFUSED'); };

test('2-3 iHost listesi okunur, adlar temizlenir, köprü atılır', async () => {
  const c = await cihazlariOku({ taban: 'http://x', fetchFn: sahteFetch });
  assert.equal(c.length, 13);
  assert.equal(c.find(x => x.seri === 'L1').ad, 'OTURMA O. LAMBA');
  assert.ok(!c.some(x => x.ad === 'Köprü'));
});
test('7 yalnız GET kullanılır', () => { assert.ok(cagrilar.length > 0); assert.ok(cagrilar.every(x => x.method === 'GET')); });
test('4 oda ve kat eşleşmesi', async () => {
  const c = await cihazlariOku({ taban: 'http://x', fetchFn: sahteFetch });
  const o = s => odaAdi(c.find(x => x.seri === s));
  assert.equal(o('L1'), 'Oturma Odası'); assert.equal(o('L2'), 'Yemek Odası'); assert.equal(o('L3'), 'Çocuk Odası');
  assert.equal(o('S2'), 'Yatak Odası'); assert.equal(o('P1'), 'Mutfak');
  assert.equal(katAdi('Oturma Odası'), 'Üst Kat'); assert.equal(katAdi('Yatak Odası'), 'Alt Kat');
});
test('5 Türkçe sorular', async () => {
  const c = await cihazlariOku({ taban: 'http://x', fetchFn: sahteFetch });
  assert.match(cevapla('Evde kaç cihaz var?', c).cevap, /13/);
  const isik = cevapla('Hangi ışıklar açık?', c);
  assert.equal(isik.niyet, 'acik_isiklar'); assert.match(isik.cevap, /OTURMA O\. LAMBA/); assert.doesNotMatch(isik.cevap, /YEMEK/); assert.doesNotMatch(isik.cevap, /ÇOCUK/);
  assert.match(cevapla('Oturma odasının sıcaklığı kaç derece?', c).cevap, /Oturma Odasında sıcaklık 22,4°.*22,5°/s);
  assert.match(cevapla('Hangi cihazlar çevrimdışı?', c).cevap, /ÇOCUK ODASI LAMBA/);
  const kat = cevapla('Üst katta hangi cihazlar açık veya aktif?', c);
  assert.match(kat.cevap, /OTURMA O\. LAMBA/); assert.doesNotMatch(kat.cevap, /YATAK/);
  assert.equal(cevapla('Salonu aç', c).niyet, 'komut_reddedildi');
  assert.equal(cevapla('asdf qwer', c).niyet, 'bilinmiyor');
});
test('kesin oda tablosu, belirsiz bırakılanlar', async () => {
  const c = await cihazlariOku({ taban: 'http://x', fetchFn: sahteFetch });
  const o = s => odaAdi(c.find(x => x.seri === s));
  assert.equal(o('S3'), 'Oturma Odası'); assert.equal(o('L4'), 'Üst Kat Hol'); assert.equal(o('P3'), 'Üst Kat Hol');
});
test('yeni oda eşleştirmeleri (12.12) ve Belirsiz kalanlar', () => {
  const ad = a => odaAdi({ ad: a });
  for (const a of ['ISITMA MODU', 'ALARM KURULU', 'ALARM KUR !', 'TABLET ŞARJİ', 'HUB LAMBASI', 'HUB IŞIK SEVİYESİ']) assert.equal(ad(a), 'Üst Kat Hol', a);
  for (const a of ['KUMANDA', 'SONOFF KAMERASI']) assert.equal(ad(a), 'Oturma Odası', a);
  for (const a of ['ANNEM PRİZ', 'TABLET İNTERNETİ']) assert.equal(ad(a), 'Belirsiz', a);
  assert.equal(katAdi(ad('KUMANDA')), 'Üst Kat'); assert.equal(katAdi(ad('ALARM KURULU')), 'Üst Kat');
});
test('BANYO alt katta listelenir', async () => {
  assert.equal(odaAdi({ ad: 'BANYO' }), 'Banyo');
  assert.equal(katAdi('Banyo'), 'Alt Kat');
  const c = [
    { ad: 'BANYO', tur: 'isik', cevrimici: true, acik: true, seviye: null, detay: null },
    { ad: 'OTURMA O. LAMBA', tur: 'isik', cevrimici: true, acik: true, seviye: null, detay: null },
  ];
  const alt = cevapla('Alt katta hangi cihazlar açık veya aktif?', c).cevap;
  assert.match(alt, /BANYO/); assert.doesNotMatch(alt, /OTURMA/);
  assert.doesNotMatch(cevapla('Üst katta hangi cihazlar açık veya aktif?', c).cevap, /BANYO/);
});
const isitma = (acik, ek = {}) => ({ ad: 'ISITMA MODU', tur: 'anahtar', cevrimici: true, acik, seviye: null, detay: null, yetenekler: ['power'], ...ek });
const lamba = { ad: 'HOL', tur: 'isik', cevrimici: true, acik: true, seviye: null, detay: null, yetenekler: ['power'] };
test('ISITMA MODU açıkken aktif sayılmaz, MANUEL MOD ayrı gösterilir', () => {
  const k = cevapla('Üst katta hangi cihazlar açık veya aktif?', [lamba, isitma(true)]).cevap;
  assert.ok(k.startsWith('Üst katta: 1 cihaz açık/aktif: HOL.'), k);
  assert.ok(k.includes('MANUEL MOD: Cosa manuel mod açık (aktif cihaz sayısına dahil değil)'), k);
  assert.doesNotMatch(k, /ısıtma çalışıyor/i);
});
test('ISITMA MODU kapalıyken de aktif sayılmaz', () => {
  const k = cevapla('Üst katta hangi cihazlar açık veya aktif?', [lamba, isitma(false)]).cevap;
  assert.ok(k.includes('1 cihaz açık/aktif: HOL.')); assert.ok(k.includes('Cosa manuel mod kapalı'));
  const yalniz = cevapla('Üst katta hangi cihazlar açık veya aktif?', [isitma(true)]).cevap;
  assert.ok(yalniz.includes('açık/aktif cihaz yok'), yalniz);
});
test('ISITMA MODU durumu okunamıyorsa tahmin yok', () => {
  for (const ek of [{ yetenekler: [] }, { cevrimici: false }]) {
    const k = cevapla('Üst katta hangi cihazlar açık veya aktif?', [lamba, isitma(true, ek)]).cevap;
    assert.match(k, /Cosa manuel mod durumu bilinmiyor/); assert.doesNotMatch(k, /manuel mod (açık|kapalı)/);
    assert.ok(k.includes('1 cihaz açık/aktif: HOL.'), k);
  }
});
test('aktif/çalışıyor ayrımı: kamera prizi, süpürge, perde aktif sayılmaz', async () => {
  const c = await cihazlariOku({ taban: 'http://x', fetchFn: sahteFetch });
  const k = cevapla('Üst katta hangi cihazlar açık veya aktif?', c).cevap;
  const [aktif, ...geri] = k.split('Perdeler:');
  assert.match(aktif, /OTURMA O. LAMBA/); assert.match(aktif, /HOL/);
  assert.doesNotMatch(aktif.split('Durumu doğrulanamayan')[0], /KAMERA|SÜPÜRGE|PERDE 1/);
  assert.match(k, /PERDE 1 %40 kapalı/); assert.match(k, /Durumu doğrulanamayan.*ÜST KAT KAMERA.*ÜST KAT SÜPÜRGE|Durumu doğrulanamayan.*ÜST KAT SÜPÜRGE/s);
  assert.doesNotMatch(k, /belirsiz/); // sahte veride Belirsiz oda kalmadı; not gösterilmemeli
});
test('Türkçe ekler', async () => {
  const c = await cihazlariOku({ taban: 'http://x', fetchFn: sahteFetch });
  assert.match(cevapla('Mutfakta ne var?', c).cevap, /^Mutfakta /);
  assert.match(cevapla('Yatak odasında ne var?', c).cevap, /^Yatak Odasında /);
  assert.match(cevapla('Mutfağın sıcaklığı kaç derece?', c).cevap, /^Mutfakta sıcaklık sensörü/);
});
test('sensör yoksa uydurma yok', async () => {
  const c = await cihazlariOku({ taban: 'http://x', fetchFn: sahteFetch });
  assert.match(cevapla('Mutfağın sıcaklığı kaç derece?', c).cevap, /sensör/i);
});
test('AI: anahtar/model yoksa kapalı', () => {
  assert.equal(aiOlustur({ apiKey: '', model: '' }).kullanilabilir, false);
  assert.equal(aiOlustur({ apiKey: 'k', model: '' }).kullanilabilir, false);
});
test('AI: limit ve hata kaydı, anahtar loga yazılmaz', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sai-'));
  let n = 0;
  const f = async (u, o) => { n++; assert.equal(o.method, 'POST'); assert.ok(!String(o.body).includes('"serial')); return { ok: true, status: 200, json: async () => ({ content: [{ type: 'text', text: 'tamam' }] }) }; };
  const ai = aiOlustur({ apiKey: 'GIZLI-ANAHTAR', baseUrl: 'http://ai', model: 'm', gunlukLimit: 2, veriDizini: d, fetchFn: f });
  const c = await cihazlariOku({ taban: 'http://x', fetchFn: sahteFetch });
  assert.equal(await ai.sor('selam', c), 'tamam'); await ai.sor('selam', c);
  await assert.rejects(() => ai.sor('selam', c), /limit/i);
  assert.equal(n, 2);
  const bozuk = aiOlustur({ apiKey: 'GIZLI-ANAHTAR', baseUrl: 'http://ai', model: 'm', gunlukLimit: 5, veriDizini: fs.mkdtempSync(path.join(os.tmpdir(), 'sai-')), fetchFn: kopukFetch });
  await assert.rejects(() => bozuk.sor('x', c));
});
async function istek(srv, yol, method = 'GET') {
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const p = srv.address().port;
  try { const r = await fetch(`http://127.0.0.1:${p}${yol}`, { method }); return { s: r.status, j: await r.json().catch(() => null) }; } finally { srv.close(); }
}
test('1 sunucu başlar, /saglik', async () => {
  const srv = sunucuOlustur({ config: yukle({}), fetchFn: sahteFetch });
  const r = await istek(srv, '/saglik'); assert.equal(r.s, 200); assert.equal(r.j.ok, true); assert.equal(r.j.ai.kullanilabilir, false);
});
test('sunucu: POST reddedilir', async () => {
  const srv = sunucuOlustur({ config: yukle({}), fetchFn: sahteFetch });
  assert.equal((await istek(srv, '/soru?q=x', 'POST')).s, 405);
});
test('6 AI koparsa kural cevabı + güvenli', async () => {
  const srv = sunucuOlustur({ config: yukle({ SONER_AI_API_KEY: 'k', SONER_AI_MODEL: 'm', SONER_AI_BASE_URL: 'http://ai', SONER_AI_VERI_DIZINI: fs.mkdtempSync(path.join(os.tmpdir(), 'sai-')) }), fetchFn: sahteFetch, aiFn: kopukFetch });
  const r = await istek(srv, '/soru?q=' + encodeURIComponent('Hangi ışıklar açık?'));
  assert.equal(r.s, 200); assert.match(r.j.cevap, /OTURMA O\. LAMBA/);
});
test('6b iHost kopuksa hata mesajı, çökmez', async () => {
  const srv = sunucuOlustur({ config: yukle({}), fetchFn: kopukFetch });
  const r = await istek(srv, '/soru?q=' + encodeURIComponent('Evde kaç cihaz var?'));
  assert.equal(r.s, 200); assert.match(r.j.cevap, /ulaşamıyorum/); assert.equal(r.j.kaynak, 'hata');
});
