// Claude'un testi: ESPN'in gerçek durum alanı biçimleriyle cevirMac (name + state + description + detail)
import test from 'node:test';
import assert from 'node:assert/strict';
import { cevirMac } from '../src/kaynak-espn.mjs';

function ham(name, state, description, detail, extra = {}) {
  return {
    id: 'M1', date: '2026-12-13T16:00Z',
    competitions: [{
      id: 'M1', date: '2026-12-13T16:00Z',
      status: { clock: 0, displayClock: "30'", period: 1, type: { id: '1', name, state, completed: state === 'post', description, detail, shortDetail: detail }, ...extra },
      competitors: [
        { id: '436', homeAway: 'home', score: '1', team: { id: '436', displayName: 'Fenerbahce' } },
        { id: '500', homeAway: 'away', score: '0', team: { id: '500', displayName: 'Rakip' } },
      ],
    }],
  };
}

const durumlar = [
  ['STATUS_SCHEDULED', 'pre', 'Scheduled', '12/13 - 7:00 PM', 'PLANLI'],
  ['STATUS_FIRST_HALF', 'in', 'First Half', "30'", 'CANLI'],
  ['STATUS_IN_PROGRESS', 'in', 'In Progress', "30'", 'CANLI'],
  ['STATUS_SECOND_HALF', 'in', 'Second Half', "70'", 'CANLI'],
  ['STATUS_HALFTIME', 'in', 'Halftime', 'HT', 'DEVRE'],
  ['STATUS_FIRST_HALF_EXTRA_TIME', 'in', 'First Half Extra Time', "95'", 'CANLI'],
  ['STATUS_SHOOTOUT', 'in', 'Shootout', 'Pens', 'CANLI'],
  ['STATUS_FULL_TIME', 'post', 'Full Time', 'FT', 'BITTI'],
  ['STATUS_FINAL_AET', 'post', 'Full Time', 'AET', 'BITTI'],
  ['STATUS_FINAL_PEN', 'post', 'Full Time', 'FT-Pens', 'BITTI'],
  ['STATUS_POSTPONED', 'post', 'Postponed', 'Postponed', 'ERTELENDI'],
  ['STATUS_CANCELED', 'post', 'Canceled', 'Canceled', 'IPTAL'],
  ['STATUS_ABANDONED', 'post', 'Abandoned', 'Abandoned', 'IPTAL'],
];

for (const [name, state, desc, detail, beklenen] of durumlar) {
  test(`ESPN ${name} (${state}) -> ${beklenen}`, () => {
    assert.equal(cevirMac(ham(name, state, desc, detail)).durum, beklenen);
  });
}

test('gerçek biçim: skor, takımlar ve fbEvMi', () => {
  const m = cevirMac(ham('STATUS_FIRST_HALF', 'in', 'First Half', "30'"));
  assert.equal(m.skorEv, 1);
  assert.equal(m.skorDep, 0);
  assert.equal(m.fbEvMi, true);
  assert.equal(m.ev, 'Fenerbahçe');
});
