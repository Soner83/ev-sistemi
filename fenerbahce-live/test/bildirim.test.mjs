import test from 'node:test';
import assert from 'node:assert/strict';
import { olustur } from '../src/bildirim.mjs';

test('kuru mod gönderimleri kaydeder ve fetch çağırmaz', async () => {
  let calls = 0; const kuru = { gonderilenler: [] };
  const b = olustur({ kuru, fetch: async () => { calls++; } });
  await b.anonsGonder('duyuru', 'oda'); await b.telegramGonder('mesaj');
  assert.equal(calls, 0); assert.equal(kuru.gonderilenler.length, 2);
});
test('gerçek modda anons gövdesini kısaltıp JSON yollar', async () => {
  const calls = []; const b = olustur({ kuru: false, anonsUrl: 'http://local.invalid', fetch: async (...args) => { calls.push(args); return { status: 200, ok: true }; }, bekle: async () => {} });
  await b.anonsGonder('x'.repeat(200)); const body = JSON.parse(calls[0][1].body);
  assert.equal(body.metin.length, 180); assert.equal(body.hedef, 'hepsi');
});
test('Telegram ağ hatasında fırlatmak yerine hata nesnesi döndürür', async () => {
  const b = olustur({ kuru: false, telegramTokenDosya: 'missing-token', telegramSohbetDosya: 'missing-chat', fetch: async () => { throw Error('ağ'); }, bekle: async () => {} });
  const r = await b.telegramGonder('mesaj'); assert.equal(r.ok, false); assert.ok(r.error);
});
