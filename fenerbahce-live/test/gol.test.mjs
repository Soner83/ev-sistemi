import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const source = readFileSync(join(root, 'ekran', 'gol.js'), 'utf8');

function harness(responses) {
  let now = 0;
  let nextTimer = 1;
  const timers = new Map();
  class FakeNode {
    constructor(tag) { this.tagName = tag; this.children = []; this.parentNode = null; this.attributes = {}; this.className = ''; this.textContent = ''; }
    setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'class') this.className = String(value); }
    appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); child.parentNode = null; return child; }
  }
  const body = new FakeNode('body');
  const document = { body, createElement: tag => new FakeNode(tag), createElementNS: (_ns, tag) => new FakeNode(tag) };
  const fetch = () => {
    const value = responses.length ? responses.shift() : new Error('offline');
    return value instanceof Error ? Promise.reject(value) : Promise.resolve({ ok: true, json: () => Promise.resolve(value) });
  };
  const context = {
    window: { location: { search: '' } }, document, fetch, AbortController,
    setTimeout(fn, delay) { const id = nextTimer++; timers.set(id, { at: now + delay, fn }); return id; },
    clearTimeout(id) { timers.delete(id); },
  };
  vm.runInNewContext(source, context);
  async function tick(ms) {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [id, timer] = due;
      timers.delete(id); now = timer.at; timer.fn();
      for (let i = 0; i < 8; i++) await Promise.resolve();
    }
    now = end;
    for (let i = 0; i < 8; i++) await Promise.resolve();
  }
  return { context, body, tick };
}

const goal = (id, yas = 500) => ({ id, yas, skor: '1-0', ev: 'Fenerbahçe', dep: 'Trabzonspor', oyuncu: 'Tadic' });

test('ilk sorgudaki eski golü oynatmaz', async () => {
  const h = harness([goal('old', 30000)]);
  await h.tick(2000);
  assert.equal(h.body.children.length, 0);
});

test('yeni gol animasyonu ekler ve dokuz saniyede kaldırır', async () => {
  const h = harness([goal('old', 30000), goal('new')]);
  await h.tick(2000);
  await h.tick(2000);
  assert.equal(h.body.children.length, 1);
  await h.tick(9000);
  assert.equal(h.body.children.length, 0);
});

test('aynı gol kimliğini ikinci kez oynatmaz', async () => {
  const h = harness([goal('same', 30000), goal('new'), { id: null }, { id: null }, { id: null }, { id: null }, goal('new')]);
  await h.tick(2000);
  await h.tick(2000);
  await h.tick(12000);
  assert.equal(h.body.children.length, 0);
  await h.tick(2000);
  assert.equal(h.body.children.length, 0);
});

test('fetch hatasında çalışmaya devam eder', async () => {
  const h = harness([new Error('network'), goal('first', 40000)]);
  await h.tick(2000);
  await h.tick(2000);
  assert.equal(h.body.children.length, 0);
});

test('genel oynatma fonksiyonunu dışa açar', () => {
  const h = harness([]);
  assert.equal(typeof h.context.window.fbGolOynat, 'function');
});

test('kaynakta bozuk Türkçe kodlama karakterleri bulunmaz', () => {
  assert.doesNotMatch(source, /Ã|Ä/);
});

test('canlı maçta skor rozeti eklenir, maç bitince kaldırılır', async () => {
  const mac = { ev: 'Fenerbahçe', dep: 'Trabzonspor', skorEv: 1, skorDep: 0, dakika: "34'", durum: 'CANLI' };
  const h = harness([{ id: null, mac }, { id: null, mac: { ...mac, skorEv: 2 } }, { id: null, mac: null }]);
  await h.tick(2000);
  assert.equal(h.body.children.length, 1);
  assert.equal(h.body.children[0].className, 'fb-skor');
  assert.equal(h.body.children[0].children.length > 2, true);
  await h.tick(2000);
  assert.equal(h.body.children.length, 1);
  await h.tick(2000);
  assert.equal(h.body.children.length, 0);
});
