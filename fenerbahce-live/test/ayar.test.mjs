import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ayarYukle, ayarKaydet, izinli, VARSAYILAN } from '../src/ayar.mjs';

test('ayar dosyası yoksa ve kısmi ise varsayılanlarla tamamlanır', () => {
  const d = mkdtempSync(join(tmpdir(), 'ayar-'));
  try { const f = join(d, 'ayar.json'); assert.deepEqual(ayarYukle(f), VARSAYILAN); writeFileSync(f, '{"telefon":false,"turler":{"sari":false}}'); const a = ayarYukle(f); assert.equal(a.telefon, false); assert.equal(a.turler.sari, false); assert.equal(a.turler.golFb, true); } finally { rmSync(d, { recursive: true, force: true }); }
});
test('anons hedefi varsayılan olarak üst kattır ve geçersiz değer üst kata çevrilir', () => {
  const d = mkdtempSync(join(tmpdir(), 'ayar-'));
  try { const f = join(d, 'ayar.json'); assert.equal(VARSAYILAN.anonsHedef, 'ust'); writeFileSync(f, '{"anonsHedef":"yanlis"}'); assert.equal(ayarYukle(f).anonsHedef, 'ust'); } finally { rmSync(d, { recursive: true, force: true }); }
});
test('ayar kaydet ve izinli sessiz saat/tip kontrollerini uygular', () => {
  const d = mkdtempSync(join(tmpdir(), 'ayar-'));
  try { const f = join(d, 'a.json'); ayarKaydet(f, { sesli: true }); assert.equal(JSON.parse(readFileSync(f)).sesli, true); assert.deepEqual(izinli(VARSAYILAN, 'GOL_FB', new Date(2026, 0, 1, 23, 45)), { anons: false, telefon: true }); assert.deepEqual(izinli(VARSAYILAN, 'GOL_FB', new Date(2026, 0, 1, 12)), { anons: true, telefon: true }); assert.deepEqual(izinli({ ...VARSAYILAN, turler: { ...VARSAYILAN.turler, sari: false } }, 'SARI'), { anons: false, telefon: false }); } finally { rmSync(d, { recursive: true, force: true }); }
});
