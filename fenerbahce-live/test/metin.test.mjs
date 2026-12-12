import test from 'node:test';
import assert from 'node:assert/strict';
import { anonsMetni, skorOku, tarihOku } from '../src/metin.mjs';

test('skoru Türkçe söyler ve Fenerbahçe golünü coşkulu duyurur', () => {
  assert.equal(skorOku(1, 0), 'bir sıfır');
  const x = anonsMetni({ tip: 'GOL_FB', oyuncu: 'Tadic', mac: { skorEv: 1, skorDep: 0, lig: 'tur.1' } });
  assert.match(x.anons, /^GOOOL!/); assert.match(x.telegram, /Skor 1-0/); assert.doesNotMatch(x.telegram, /Süper Lig/); assert.ok(x.anons.length <= 170);
});
test('kart anonsunda oyuncu adı vardır', () => assert.match(anonsMetni({ tip: 'SARI', oyuncu: 'Oyuncu', mac: {} }).anons, /Oyuncu/));
test('sonuç bilgisi puan ve sırayı içerir', () => {
  const x = anonsMetni({ tip: 'SONUC_PUAN', puan: { puan: 40, sira: 3, galibiyet: 12, beraberlik: 4, maglubiyet: 2 }, lider: { puan: 45 }, mac: {} });
  assert.match(x.anons, /kırk puanla üç/);
});
test('sonraki maç tarihi Istanbul saatine göre Türkçe okunur ve Telegram biçimi korunur', () => {
  const iso = '2026-12-13T16:00:00Z';
  assert.equal(tarihOku(iso), 'on üç Aralık Pazar günü saat on dokuz');
  const x = anonsMetni({ tip: 'SONUC_PUAN', puan: { puan: 24, sira: 5, galibiyet: 7, beraberlik: 3, maglubiyet: 2 }, lider: { puan: 30 }, mac: { lig: 'tur.1' }, sonrakiMac: { tarih: iso } });
  assert.match(x.anons, /Süper Lig'de Fenerbahçe yirmi dört puanla beşinci sırada/);
  assert.match(x.anons, /on üç Aralık Pazar günü saat on dokuz/);
  assert.match(x.telegram, /13 Aralık Pazar 19:00/);
});
test('lider ve hatırlatma ifadeleri doğru okunur', () => {
  const puan = anonsMetni({ tip: 'SONUC_PUAN', puan: { puan: 40, sira: 1 }, lider: { puan: 40 }, mac: { lig: 'uefa.champions' } });
  assert.match(puan.anons, /\u015eampiyonlar Ligi'nde Fenerbahçe kırk puanla lider/);
  const hatirlatma = anonsMetni({ tip: 'HATIRLATMA', dakika: '15', mac: { ev: 'Fenerbahçe', dep: 'Rakip' } });
  assert.equal(hatirlatma.anons, 'Fenerbahçe maçına on beş dakika kaldı. Fenerbahçe ile Rakip.');
});
