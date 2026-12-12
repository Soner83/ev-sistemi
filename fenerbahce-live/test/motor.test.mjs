import test from 'node:test';
import assert from 'node:assert/strict';
import { adimlar, varIptal, ertelenmis, iptal } from './simulator.mjs';
import { farkla, maclariPenceresi, durumYukle, durumKaydet } from '../src/motor.mjs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('simülatör adımlarından bütün maç olaylarını ve skor gollerini üretir', () => {
  const steps = adimlar(); let prev = null, sent = new Set(), types = [];
  for (const now of steps) { const r = farkla(prev, now, sent); sent = r.gonderilenler; types.push(...r.olaylar.map(x => x.tip)); prev = now; }
  for (const t of ['MAC_BASLADI','GOL_FB','GOL_RAKIP','SARI','KIRMIZI','DEVRE_ARASI','IKINCI_YARI','MAC_BITTI']) assert.ok(types.includes(t), t);
  assert.equal(types.filter(x => x === 'GOL_FB').length, 2);
  const again = farkla(steps[8], steps[8], sent); assert.equal(again.olaylar.length, 0);
});
test('ilk gözlemde geçmiş golleri anons etmez', () => {
  const live = adimlar()[8], r = farkla(null, live, []); assert.deepEqual(r.olaylar, []); assert.ok(r.gonderilenler.size);
});
test('VAR skor düşüşünde gol iptali üretir', () => {
  const [a,b] = varIptal(); const r = farkla(a,b,new Set()); assert.ok(r.olaylar.some(x => x.tip === 'GOL_IPTAL'));
});
test('ertelenme ve iptali değişim başına bir kez üretir', () => {
  for (const [steps, tip] of [[ertelenmis(),'ERTELENDI'],[iptal(),'IPTAL']]) { const a=farkla(steps[0],steps[1],[]); assert.equal(a.olaylar.filter(x=>x.tip===tip).length,1); assert.equal(farkla(steps[1],steps[1],a.gonderilenler).olaylar.length,0); }
});
test('mac pencereleri ve atomik durum dosyası', () => {
  const now=Date.parse('2026-12-13T16:45:00Z'), m=adimlar()[0], {hatirlatma,takip}=maclariPenceresi([m],now); assert.equal(hatirlatma.length,1); assert.equal(takip.length,0);
  const takipNow=Date.parse('2026-12-13T17:00:00Z');
  for (const durum of ['PLANLI','CANLI','DEVRE']) assert.equal(maclariPenceresi([{...m,durum}],takipNow).takip.length,1);
  for (const durum of ['BITTI','ERTELENDI','IPTAL']) assert.equal(maclariPenceresi([{...m,durum}],takipNow).takip.length,0);
  const dir=mkdtempSync(join(tmpdir(),'motor-')); try { const f=join(dir,'state.json'); assert.deepEqual(durumYukle(f),{}); durumKaydet(f,{x:1}); assert.deepEqual(durumYukle(f),{x:1}); } finally { rmSync(dir,{recursive:true,force:true}); }
});
