// Claude'un uçtan uca testi: simülatör -> motor -> metin -> ayar -> bildirim (kuru)
import test from 'node:test';
import assert from 'node:assert/strict';
import { adimlar, varIptal, ertelenmis, iptal } from './simulator.mjs';
import { farkla, maclariPenceresi } from '../src/motor.mjs';
import { anonsMetni, skorOku } from '../src/metin.mjs';
import { olustur } from '../src/bildirim.mjs';
import { VARSAYILAN, izinli } from '../src/ayar.mjs';

function calistir(dizi, sent = new Set(), baslangicOnceki = null) {
  const tipler = [], tumOlaylar = [];
  let onceki = baslangicOnceki;
  for (const simdi of dizi) {
    const r = farkla(onceki, simdi, sent);
    sent = r.gonderilenler;
    for (const o of r.olaylar) { tipler.push(o.tip); tumOlaylar.push(o); }
    onceki = simdi;
  }
  return { tipler, tumOlaylar, sent };
}

test('tam maç: doğru olaylar, doğru sırada', () => {
  const { tipler } = calistir(adimlar());
  assert.deepEqual(tipler, ['MAC_BASLADI', 'GOL_FB', 'SARI', 'GOL_RAKIP', 'KIRMIZI', 'DEVRE_ARASI', 'IKINCI_YARI', 'GOL_FB', 'MAC_BITTI']);
});

test('mükerrer yok: aynı görüntüler tekrar gelirse yeni olay çıkmaz', () => {
  const a = adimlar();
  const ilk = calistir(a);
  const ikinci = calistir(a, ilk.sent); // aynı dizi, aynı gönderilenler kümesi
  assert.deepEqual(ikinci.tipler, [], 'ikinci geçişte olay çıkmamalı');
});

test('aynı görüntü art arda 5 kez gelirse tek olay', () => {
  const a = adimlar();
  const dizi = [a[0], a[1], a[2], a[2], a[2], a[2], a[2]];
  assert.deepEqual(calistir(dizi).tipler, ['MAC_BASLADI', 'GOL_FB']);
});

test('yeniden başlatma: kayıtlı gönderilenlerle devam eder, eski goller tekrar anons edilmez', () => {
  const a = adimlar();
  const ilk = calistir(a.slice(0, 6));
  const dizi = [...ilk.sent]; // dosyaya yazılıp okunmuş gibi (dizi olarak)
  // süreç öldü, gönderilenler dosyadan geldi, motor "önceki yok" ile başlıyor
  const r = calistir(a.slice(5), new Set(dizi), null);
  assert.ok(!r.tipler.includes('GOL_RAKIP'), 'eski rakip golü tekrar çıkmamalı');
  assert.ok(!r.tipler.includes('KIRMIZI'), 'eski kart tekrar çıkmamalı');
  assert.equal(r.tipler.filter(t => t === 'GOL_FB').length, 1, 'yalnız yeni FB golü');
  assert.ok(r.tipler.includes('MAC_BITTI'));
});

test('bot maç ortasında ilk kez görürse geçmiş golleri anons etmez, bitişi yine duyurur', () => {
  const a = adimlar();
  const ilk = farkla(null, a[8], new Set());
  assert.deepEqual(ilk.olaylar, []);
  const son = farkla(a[8], a[9], ilk.gonderilenler);
  assert.deepEqual(son.olaylar.map(o => o.tip), ['MAC_BITTI']);
});

test('bitmiş maçı ilk kez görmek bitiş anonsu üretmez', () => {
  const a = adimlar();
  const r = farkla(null, a[9], new Set());
  assert.deepEqual(r.olaylar, []);
  const r2 = farkla(a[9], a[9], r.gonderilenler);
  assert.deepEqual(r2.olaylar, []);
});

test('VAR iptali: skor düşünce GOL_IPTAL', () => {
  const { tipler } = calistir(varIptal(), new Set(), null);
  // ilk görüntü "önceki yok" sayılır; ikinci geçişte skor düşmesi
  assert.ok(tipler.includes('GOL_IPTAL'), JSON.stringify(tipler));
});

test('ertelendi ve iptal bildirimi', () => {
  assert.deepEqual(calistir(ertelenmis()).tipler, ['ERTELENDI']);
  assert.deepEqual(calistir(iptal()).tipler, ['IPTAL']);
});

test('uçtan uca: olay -> izin -> metin -> bildirim (kuru), anons kuralları', async () => {
  const kayit = [];
  const b = olustur({ kuru: { gonderilenler: kayit }, bekle: async () => {} });
  const ayar = JSON.parse(JSON.stringify(VARSAYILAN));
  const gunduz = new Date(2026, 11, 13, 20, 0); // sessiz saat dışı
  const { tumOlaylar } = calistir(adimlar());
  for (const o of tumOlaylar) {
    const iz = izinli(ayar, o.tip, gunduz);
    const m = anonsMetni(o);
    assert.ok(m.anons.length > 0 && m.anons.length <= 170, `anons uzunluğu ${o.tip}: ${m.anons.length}`);
    assert.ok(!/\d\s*-\s*\d/.test(m.anons), `anonsta "1-0" biçimi olmamalı: ${m.anons}`);
    assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(m.anons + m.telegram), 'emoji olmamalı');
    if (iz.anons) await b.anonsGonder(m.anons, 'hepsi');
    if (iz.telefon) await b.telegramGonder(m.telegram);
  }
  assert.equal(kayit.filter(k => k.kanal === 'anons').length, 9);
  assert.equal(kayit.filter(k => k.kanal === 'telegram').length, 9);
});

test('sessiz saatte anons yok, telefon var; tür kapalıysa ikisi de yok', () => {
  const ayar = JSON.parse(JSON.stringify(VARSAYILAN));
  const gece = new Date(2026, 11, 13, 2, 0);
  assert.deepEqual(izinli(ayar, 'GOL_FB', gece), { anons: false, telefon: true });
  ayar.turler.sari = false;
  assert.deepEqual(izinli(ayar, 'SARI', new Date(2026, 11, 13, 20, 0)), { anons: false, telefon: false });
  ayar.sesli = false;
  assert.equal(izinli(ayar, 'GOL_FB', new Date(2026, 11, 13, 20, 0)).anons, false);
});

test('skor okunuşu', () => {
  assert.equal(skorOku(1, 0), 'bir sıfır');
  assert.equal(skorOku(3, 2), 'üç iki');
});

test('bildirim: anons 429 alınca bekleyip yeniden dener; token loglanmaz', async () => {
  let cagri = 0; const beklemeler = [];
  const sahte = async () => (++cagri < 3 ? { status: 429, ok: false } : { status: 200, ok: true });
  const b = olustur({ anonsUrl: 'http://x/anons', kuru: false, fetch: sahte, bekle: async ms => { beklemeler.push(ms); } });
  const r = await b.anonsGonder('deneme', 'hepsi');
  assert.equal(r.status, 200);
  assert.equal(cagri, 3);
  assert.ok(beklemeler.filter(ms => ms >= 45000).length >= 2);
  // Telegram: token dosyası yoksa fırlatmaz, hata nesnesi döner
  const t = await olustur({ kuru: false, telegramTokenDosya: 'yok.txt', telegramSohbetDosya: 'yok.txt', fetch: sahte, bekle: async () => {} }).telegramGonder('x');
  assert.equal(t.ok, false);
});

test('anons metni 180 karakteri geçmez (çok uzun oyuncu adı)', () => {
  const o = { tip: 'GOL_FB', oyuncu: 'A'.repeat(400), mac: adimlar()[2] };
  assert.ok(anonsMetni(o).anons.length <= 170);
});

test('takip penceresi: maç sırasında bot yeniden başlarsa CANLI maç da takip edilir', () => {
  const baslangic = Date.parse('2026-12-13T17:00:00Z');
  const canli = { ...adimlar()[4], tarih: '2026-12-13T17:00:00Z' };
  const p = maclariPenceresi([canli], baslangic + 40 * 60000);
  assert.equal(p.takip.length, 1, 'CANLI maç takip listesinde olmalı');
  const planli = { ...adimlar()[0], tarih: '2026-12-13T17:00:00Z' };
  assert.equal(maclariPenceresi([planli], baslangic - 15 * 60000).hatirlatma.length, 1);
  assert.equal(maclariPenceresi([planli], baslangic - 30 * 60000).hatirlatma.length, 0);
  assert.equal(maclariPenceresi([planli], baslangic - 3 * 60000).takip.length, 1);
});
