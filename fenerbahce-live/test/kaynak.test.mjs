import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cevirMac, cevirOlaylar, cevirPuan, takimAdi, kaynak, takimProgrami, canliMac, puanDurumu } from '../src/kaynak-espn.mjs';
const sample = name => JSON.parse(readFileSync(new URL(`./ornek/${name.endsWith('.json') ? name : `${name}.json`}`, import.meta.url), 'utf8'));

test('scoreboard ve schedule Mac biçimine çevrilir', () => {
  const sb = sample('scoreboard-tur-1.json'), m = cevirMac({ ...sb.events[0], league: 'tur.1' });
  assert.equal(m.lig, 'tur.1'); assert.equal(m.id, sb.events[0].id); assert.equal(m.durum, 'BITTI');
  const schedule = sample('teams-436-schedule.json'), away = cevirMac(schedule.events[0]);
  assert.equal(away.fbEvMi, false); assert.equal(away.skorDep, 2);
});
test('keyEvents gol, kendi kalesine ve kart türlerini çevirir', () => {
  const sb = sample('scoreboard-tur-1.json'), m = cevirMac({ ...sb.events[0], league: 'tur.1' });
  const events = cevirOlaylar(sample('summary-tur-1.json'), m);
  assert.ok(events.some(x => x.tur === 'KENDI_KALESINE'));
  assert.ok(events.some(x => x.tur === 'GOL'));
  assert.ok(events.some(x => x.tur === 'SARI'));
  assert.ok(events.every(x => x.anahtar && x.dakika));
});
test('puan tablosunu normalize eder', () => {
  const rows = cevirPuan(sample('standings-tur-1.json'));
  assert.ok(rows.length); assert.ok(rows[0].takimId); assert.ok('puan' in rows[0]);
});
test('API çağrıları enjekte edilen GET fetch kullanır ve hatayı yukarı taşır', async () => {
  const old = kaynak.fetch, requests = [];
  kaynak.fetch = async (url, options) => { requests.push([String(url), options.method]); return { ok: true, json: async () => ({ events: [] }) }; };
  try { assert.deepEqual(await takimProgrami(), []); assert.equal(requests.length, 8); assert.ok(requests.every(x => x[1] === 'GET')); assert.equal(requests.filter(x => x[0].includes('fixture=true')).length, 4); }
  finally { kaynak.fetch = old; }
  kaynak.fetch = async () => ({ ok: false, status: 503 });
  try { await assert.rejects(puanDurumu('tur.1'), /503/); } finally { kaynak.fetch = old; }
});
test('takimProgrami normal ve fixture maclarini birlestirir ve tekrari kaldirir', async () => {
  const old = kaynak.fetch;
  const match = (id, date, state = 'pre') => ({ id, date, competitions: [{ date, competitors: [{ homeAway: 'home', id: '436', team: { id: '436', displayName: 'Fenerbahce' } }, { homeAway: 'away', id: '2', team: { id: '2', displayName: 'Rakip' } }], status: { type: { state } } }] });
  kaynak.fetch = async url => {
    const u = String(url);
    if (u.includes('uefa.europa.conf')) return { ok: false, status: 503 };
    const events = u.includes('fixture=true') ? [match('future-2', '2027-01-27T20:00:00Z'), match('duplicate', '2027-01-20T20:00:00Z')] : [match('played', '2026-12-01T20:00:00Z'), match('duplicate', '2027-01-20T20:00:00Z', 'post')];
    return { ok: true, json: async () => ({ events }) };
  };
  try {
    const matches = await takimProgrami();
    assert.deepEqual(matches.map(m => m.id), ['played', 'duplicate', 'future-2']);
    assert.equal(matches.filter(m => m.id === 'duplicate').length, 1);
    assert.equal(matches.find(m => m.id === 'future-2').durum, 'PLANLI');
  } finally { kaynak.fetch = old; }
});
test('takimProgrami tum istekler basarisizsa Error firlatir', async () => {
  const old = kaynak.fetch; kaynak.fetch = async () => ({ ok: false, status: 503 });
  try { await assert.rejects(takimProgrami(), /ESPN/); } finally { kaynak.fetch = old; }
});test('canlı maç summary cevabını kullanır', async () => {
  const old = kaynak.fetch;
  kaynak.fetch = async url => ({ ok: true, json: async () => String(url).includes('summary?') ? sample('summary-tur-1.json') : sample('scoreboard-tur-1.json') });
  try { const m = await canliMac('tur.1', sample('scoreboard-tur-1.json').events[0].id); assert.equal(m.id, '401888364'); assert.ok(m.olaylar.length); }
  finally { kaynak.fetch = old; }
});

test('ESPN takim adlarini Turkce karakterlerle normalize eder', () => {
  assert.equal(takimAdi('Fenerbahce'), 'Fenerbah\u00e7e');
  assert.equal(takimAdi('Istanbul Basaksehir'), '\u0130stanbul Ba\u015fak\u015fehir');
  assert.equal(takimAdi('Caykur Rizespor'), '\u00c7aykur Rizespor');
  assert.equal(takimAdi('Unknown FC'), 'Unknown FC');
  const m = cevirMac({ competitions: [{ competitors: [{ homeAway: 'home', team: { displayName: 'Fenerbahce' } }, { homeAway: 'away', team: { displayName: 'Besiktas' } }], status: { type: { state: 'pre' } } }] });
  assert.equal(m.ev, 'Fenerbah\u00e7e'); assert.equal(m.dep, 'Be\u015fikta\u015f');
  assert.equal(cevirPuan({ standings: { entries: [{ team: { displayName: 'Kasimpasa' }, stats: [] }] } })[0].takim, 'Kas\u0131mpa\u015fa');
});
