import test from 'node:test';
import assert from 'node:assert/strict';
import { tahminiTablo } from '../src/tahmin.mjs';
const satir = (sira, id, takim, puan, averaj = 0) => ({ sira, takimId: String(id), takim, oynanan: 10, galibiyet: 0, beraberlik: 0, maglubiyet: 0, atilan: 10, yenilen: 10 - averaj, averaj, puan });
const temel = [satir(1, 1, 'Lider', 30), satir(2, 2, 'Gala', 22), satir(3, 436, 'Fenerbahçe', 20), satir(4, 5, 'Rakip', 21)];
const mac = (a, b, durum = 'CANLI') => ({ durum, evId: '436', depId: '5', skorEv: a, skorDep: b });
test('Fenerbahçe öne geçince +3 puan, sıra yükselir', () => {
  const t = tahminiTablo(temel, mac(1, 0)), fb = t.find(s => s.takimId === '436');
  assert.equal(fb.puan, 23); assert.equal(fb.sira, 2); assert.equal(fb.oynanan, 11); assert.equal(fb.canli, true);
  assert.equal(t.find(s => s.takimId === '5').puan, 21);
});
test('gol yiyince puan düşer: 1-0 → 1-1 → 1-2', () => {
  assert.equal(tahminiTablo(temel, mac(1, 1)).find(s => s.takimId === '436').puan, 21);
  assert.equal(tahminiTablo(temel, mac(1, 2)).find(s => s.takimId === '436').puan, 20);
  assert.equal(tahminiTablo(temel, mac(1, 2)).find(s => s.takimId === '5').puan, 24);
});
test('temel tablo değişmez; planlı maçta tahmin yok', () => {
  const kopya = JSON.stringify(temel); tahminiTablo(temel, mac(3, 0)); assert.equal(JSON.stringify(temel), kopya);
  assert.deepEqual(tahminiTablo(temel, mac(0, 0, 'PLANLI')), temel);
});
