// Claude'un testi: flow.json içindeki işlev düğümlerini sahte bir Node-RED ortamında (vm) çalıştırır.
// Gerçek ağ yok: http/https sahte, dosyalar geçici klasörde, saat sahte (UTC konteyner gibi).
process.env.TZ = 'UTC';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import realfs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';

const KOK = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FLOW = JSON.parse(realfs.readFileSync(path.join(KOK, 'flow.json'), 'utf8'));
const dugum = ad => FLOW.find(n => n.type === 'function' && n.name === ad);
const START = Date.parse('2026-12-13T16:00:00Z'); // 19:00 İstanbul

function ortam(baslangicSaat) {
  const tmp = realfs.mkdtempSync(path.join(os.tmpdir(), 'fbtest-'));
  const map = p => (typeof p === 'string' && p.startsWith('/data/') ? path.join(tmp, p.slice(6)) : p);
  const sfs = new Proxy(realfs, { get(t, k) { const v = t[k]; return typeof v === 'function' ? (...a) => v.apply(t, a.map(map)) : v; } });
  const st = { now: baslangicSaat, durum: 'pre', skorEv: 0, olaylar: [], espnHata: false, calls: [] };
  const net = hedef => ({
    request(target, opts, cb) {
      const req = new EventEmitter(); let body = '';
      req.write = c => { body += c; }; req.destroy = e => req.emit('error', e);
      req.end = () => {
        const url = String(target), method = (opts && opts.method) || 'GET';
        st.calls.push({ url, method, body });
        const r = cevap(url, method, body, st);
        setImmediate(() => {
          const res = new EventEmitter(); res.statusCode = r.status; res.headers = {}; res.setEncoding = () => {}; res.resume = () => {};
          cb(res); res.emit('data', JSON.stringify(r.json)); res.emit('end');
        });
      };
      return req;
    },
  });
  const store = new Map();
  const flow = { get: k => store.get(k), set: (k, v) => { store.set(k, v); } };
  const node = { warn() {}, error() {}, log() {}, status() {} };
  const ctx = vm.createContext({
    // Node-RED işlev düğümü kum havuzunun gerçekten sunduğu şeyler (AbortController, fetch YOK):
    Buffer, URL, URLSearchParams, setTimeout, clearTimeout, setInterval, clearInterval, setImmediate, clearImmediate, console,
    __now: () => st.now,
  });
  vm.runInContext('globalThis.Date = class extends Date { constructor(...a) { if (a.length) super(...a); else super(__now()); } static now() { return __now(); } };', ctx);
  const calistir = async (ad, msg = {}) => {
    const n = dugum(ad);
    assert.ok(n, `düğüm yok: ${ad}`);
    const fn = vm.runInContext(`(async function (node, flow, global, context, env, fs, http, https, msg) {\n${n.func}\n})`, ctx);
    return fn(node, flow, { get() {}, set() {} }, { get() {}, set() {} }, { get() {} }, sfs, net('http'), net('https'), msg);
  };
  const dosya = p => path.join(tmp, p);
  return { st, flow, store, calistir, dosya, tmp };
}

const rakip = { id: '500', homeAway: 'away', score: '0', team: { id: '500', displayName: 'Rakip' } };
function olayHam(st) {
  const adlar = { pre: ['STATUS_SCHEDULED', 'pre', 'Scheduled'], in: ['STATUS_FIRST_HALF', 'in', 'First Half'], ht: ['STATUS_HALFTIME', 'in', 'Halftime'], post: ['STATUS_FULL_TIME', 'post', 'Full Time'] }[st.durum];
  return {
    id: 'M1', date: st.tarih || '2026-12-13T16:00Z',
    competitions: [{ id: 'M1', date: st.tarih || '2026-12-13T16:00Z', status: { clock: 1800, displayClock: "30'", period: 1, type: { name: adlar[0], state: adlar[1], description: adlar[2], detail: "30'", completed: adlar[1] === 'post' } },
      competitors: [{ id: '436', homeAway: 'home', score: String(st.skorEv), team: { id: '436', displayName: 'Fenerbahce' } }, rakip] }],
  };
}
function cevap(url, method, body, st) {
  if (/api\.telegram\.org/.test(url)) return { status: 200, json: { ok: true } };
  if (/127\.0\.0\.1:1880\/anons/.test(url)) return { status: 200, json: { ok: true } };
  if (/site\.api\.espn\.com/.test(url)) {
    if (st.espnHata) return { status: 500, json: {} };
    const tur = /\/tur\.1\//.test(url);
    if (/\/schedule/.test(url)) return { status: 200, json: { events: tur && !/fixture=true/.test(url) ? [olayHam(st)] : [] } };
    if (/\/scoreboard/.test(url)) return { status: 200, json: { events: tur ? [olayHam(st)] : [] } };
    if (/\/summary/.test(url)) return { status: 200, json: { keyEvents: st.olaylar, header: { competitions: [] } } };
    if (/\/standings/.test(url) && st.tabloHata) return { status: 500, json: {} };
    if (/\/standings/.test(url)) return { status: 200, json: { children: [{ standings: { entries: [
      { team: { id: '1', displayName: 'Galatasaray' }, stats: [{ name: 'rank', value: 1 }, { name: 'points', value: 35 }, { name: 'gamesPlayed', value: 14 }, { name: 'wins', value: 11 }, { name: 'ties', value: 2 }, { name: 'losses', value: 1 }] },
      { team: { id: '436', displayName: 'Fenerbahce' }, stats: [{ name: 'rank', value: 5 }, { name: 'points', value: 24 }, { name: 'gamesPlayed', value: 14 }, { name: 'wins', value: 7 }, { name: 'ties', value: 3 }, { name: 'losses', value: 4 }] },
    ] } }] } };
  }
  return { status: 404, json: {} };
}
const gol = (dk, oyuncu) => ({ type: { type: 'goal', text: 'Goal' }, team: { id: '436' }, clock: { displayValue: dk }, participants: [{ athlete: { displayName: oyuncu } }], scoringPlay: true });
const bekle = ms => new Promise(r => setTimeout(r, ms));
const yerel = { req: { ip: '127.0.0.1' } };
const telegramlar = e => e.st.calls.filter(c => /api\.telegram\.org/.test(c.url));
const anonslar = e => e.st.calls.filter(c => /127\.0\.0\.1:1880\/anons/.test(c.url));
function sirlar(e) {
  realfs.mkdirSync(e.dosya('fenerbahce-live/gizli'), { recursive: true });
  realfs.writeFileSync(e.dosya('fenerbahce-live/gizli/telegram-token.txt'), 'TESTTOKEN');
  realfs.writeFileSync(e.dosya('fenerbahce-live/gizli/telegram-chat-id.txt'), '12345');
}

test('derleme: tüm işlev düğümleri çözümlenir ve yalnız yeni sekmeye aittir', () => {
  assert.equal(FLOW[0].type, 'tab');
  assert.equal(FLOW[0].id, 'fb7a1e0000000000');
  for (const n of FLOW.slice(1)) {
    assert.equal(n.z, 'fb7a1e0000000000');
    assert.ok(n.id.startsWith('fb7a1e'));
  }
  assert.ok(dugum('FB MOTOR'));
});

test('ilk çalışma: ayar.json sesli:false, program çekilir, hata yok', async () => {
  const e = ortam(START - 5 * 3600e3);
  await e.calistir('FB MOTOR');
  const ayar = JSON.parse(realfs.readFileSync(e.dosya('fenerbahce-live/ayar.json'), 'utf8'));
  assert.equal(ayar.sesli, false);
  assert.equal(ayar.telefon, true);
  const d = JSON.parse(realfs.readFileSync(e.dosya('fenerbahce-live/durum.json'), 'utf8'));
  assert.equal((d.hata && d.hata.sayi) || 0, 0, JSON.stringify(d.hata));
  assert.ok(realfs.existsSync(e.dosya('fenerbahce-live/program.json')));
  assert.equal(anonslar(e).length, 0);
  assert.equal(telegramlar(e).length, 0);
});

test('hatırlatma: 15 dk kala telefon gider, anons gitmez (sesli kapalı), tekrarı yok', async () => {
  const e = ortam(START - 5 * 3600e3);
  sirlar(e);
  await e.calistir('FB MOTOR');           // program çekilir
  e.st.now = START - 15 * 60e3;
  await e.calistir('FB MOTOR'); await bekle(80);
  assert.equal(telegramlar(e).length, 1);
  assert.match(decodeURIComponent(telegramlar(e)[0].body.replace(/\+/g, ' ')), /15|on be/i);
  assert.equal(anonslar(e).length, 0);
  e.st.now += 61e3;
  await e.calistir('FB MOTOR'); await bekle(80);
  assert.equal(telegramlar(e).length, 1, 'hatırlatma ikinci kez gitmemeli');
});

test('canlı maç: ilk görüşte eski olay yok, gol gelince telefon, tekrar yok, anons kapalı', async () => {
  const e = ortam(START - 5 * 3600e3);
  sirlar(e);
  await e.calistir('FB MOTOR');
  e.st.now = START + 30 * 60e3; e.st.durum = 'in';
  await e.calistir('FB MOTOR'); await bekle(80);          // ilk görüş: canlı, olay yok
  const once = telegramlar(e).length;
  e.st.now += 70e3; e.st.skorEv = 1; e.st.olaylar = [gol("33'", 'Oyuncu Bir')];
  await e.calistir('FB MOTOR'); await bekle(80);
  const sonra = telegramlar(e);
  assert.equal(sonra.length, once + 1, 'gol için tam bir telefon mesajı: ' + sonra.map(c => decodeURIComponent(c.body.replace(/\+/g, ' '))).join(' || '));
  assert.match(decodeURIComponent(sonra[sonra.length - 1].body.replace(/\+/g, ' ')), /gol/i);
  assert.equal(anonslar(e).length, 0);
  e.st.now += 70e3;
  await e.calistir('FB MOTOR'); await bekle(80);          // aynı görüntü: mükerrer yok
  assert.equal(telegramlar(e).length, once + 1, 'tekrar: ' + telegramlar(e).map(c => decodeURIComponent(c.body.replace(/\+/g, ' '))).join(' || '));
});

test('yeniden başlatma: durum dosyasından devam, eski gol tekrarlanmaz', async () => {
  const e = ortam(START - 5 * 3600e3);
  sirlar(e);
  await e.calistir('FB MOTOR');
  e.st.now = START + 30 * 60e3; e.st.durum = 'in';
  await e.calistir('FB MOTOR');
  e.st.now += 70e3; e.st.skorEv = 1; e.st.olaylar = [gol("33'", 'Oyuncu Bir')];
  await e.calistir('FB MOTOR'); await bekle(80);
  const n = telegramlar(e).length;
  e.flow.set('mesgul', 0); e.store.clear();               // Node-RED yeniden başladı: bağlam gitti, dosyalar kaldı
  e.st.now += 70e3;
  await e.calistir('FB MOTOR'); await bekle(80);
  assert.equal(telegramlar(e).length, n, 'yeniden başlatmadan sonra aynı gol tekrar gelmemeli');
});

test('sesli açık: gündüz anons gider, gece (İstanbul 00:30) anons yok ama telefon var', async () => {
  const e = ortam(START - 5 * 3600e3);
  sirlar(e);
  await e.calistir('FB MOTOR');
  const r = await e.calistir('POST /fb/api/ayar', { ...yerel, payload: { sesli: true } });
  assert.equal(r.payload.ayar.sesli, true);
  e.st.now = START + 30 * 60e3; e.st.durum = 'in';
  await e.calistir('FB MOTOR');
  e.st.now += 70e3; e.st.skorEv = 1; e.st.olaylar = [gol("33'", 'Oyuncu Bir')];
  await e.calistir('FB MOTOR'); await bekle(80);
  assert.equal(anonslar(e).length, 1, 'gündüz anons gitmeli');
  const govde = JSON.parse(anonslar(e)[0].body);
  assert.ok(govde.metin.length <= 180);
  assert.equal(govde.hedef, 'ust', 'anons yalnız Üst Kat hoparlöre gitmeli');
  // gece: maç 2026-12-14 00:00 İstanbul (21:00 UTC), şimdi 00:30 İstanbul
  const gece = Date.parse('2026-12-13T21:00:00Z');
  const g = ortam(gece - 5 * 3600e3); g.st.tarih = '2026-12-13T21:00Z';
  sirlar(g);
  await g.calistir('FB MOTOR');
  await g.calistir('POST /fb/api/ayar', { ...yerel, payload: { sesli: true } });
  g.st.now = gece + 30 * 60e3; g.st.durum = 'in';
  await g.calistir('FB MOTOR');
  g.st.now += 70e3; g.st.skorEv = 1; g.st.olaylar = [gol("33'", 'Oyuncu Bir')];
  await g.calistir('FB MOTOR'); await bekle(80);
  assert.equal(anonslar(g).length, 0, 'gece anons olmamalı');
  assert.ok(telegramlar(g).length >= 1, 'gece telefon mesajı yine de gitmeli');
});

test('kaynak hatası: geri çekilme (backoff), sonra toparlanma', async () => {
  const e = ortam(START - 5 * 3600e3);
  e.st.espnHata = true;
  await e.calistir('FB MOTOR');
  let d = JSON.parse(realfs.readFileSync(e.dosya('fenerbahce-live/durum.json'), 'utf8'));
  assert.equal(d.hata.sayi, 1);
  const cagri = e.st.calls.length;
  e.st.now += 5e3;                                          // backoff süresi dolmadan
  await e.calistir('FB MOTOR');
  assert.equal(e.st.calls.length, cagri, 'backoff içinde yeniden denememeli');
  e.st.now += 60e3; e.st.espnHata = false;                  // süre doldu, kaynak düzeldi
  await e.calistir('FB MOTOR');
  d = JSON.parse(realfs.readFileSync(e.dosya('fenerbahce-live/durum.json'), 'utf8'));
  assert.equal(d.hata.sayi, 0);
});

test('maç bitince sonuç+puan bildirimi gider', async () => {
  const e = ortam(START - 5 * 3600e3);
  sirlar(e);
  await e.calistir('FB MOTOR');
  e.st.now = START + 30 * 60e3; e.st.durum = 'in';
  await e.calistir('FB MOTOR');
  e.st.now += 70e3; e.st.durum = 'post'; e.st.skorEv = 2;
  await e.calistir('FB MOTOR'); await bekle(120);
  const metinler = telegramlar(e).map(c => decodeURIComponent(c.body.replace(/\+/g, ' ')));
  assert.ok(metinler.some(m => /sona erdi/i.test(m)), 'maç sonu mesajı');
  assert.ok(metinler.some(m => /24 puan|kırk|yirmi dört|beşinci/i.test(m)), 'puan durumu mesajı: ' + metinler.join(' || '));
});

test('simule ucu: ağ yok, doğru olay ve metin', async () => {
  const e = ortam(START);
  const r = await e.calistir('POST /fb/api/simule', { ...yerel, payload: { adim: 2 } });
  assert.equal(r.payload.ok, true);
  assert.equal(r.payload.olaylar[0].tip, 'GOL_FB');
  assert.match(r.payload.olaylar[0].metin.anons, /GOOOL/);
  assert.equal(e.st.calls.length, 0);
});

test('kurulum: bir kez yazar, ikincisi 409, yanıtta değer yok', async () => {
  const e = ortam(START);
  const r1 = await e.calistir('POST /fb/api/kurulum', { ...yerel, payload: { telegramToken: 'GIZLI-TOKEN-XYZ', telegramSohbet: '999' } });
  assert.equal(r1.payload.ok, true);
  assert.ok(!JSON.stringify(r1).includes('GIZLI-TOKEN-XYZ'));
  assert.equal(realfs.readFileSync(e.dosya('fenerbahce-live/gizli/telegram-token.txt'), 'utf8'), 'GIZLI-TOKEN-XYZ');
  const r2 = await e.calistir('POST /fb/api/kurulum', { ...yerel, payload: { telegramToken: 'BASKA', telegramSohbet: '1' } });
  assert.equal(r2.statusCode, 409);
  assert.equal(realfs.readFileSync(e.dosya('fenerbahce-live/gizli/telegram-token.txt'), 'utf8'), 'GIZLI-TOKEN-XYZ');
});

test('yerel olmayan istek reddedilir (durum, ayar, test, kurulum, simule)', async () => {
  const e = ortam(START);
  const dis = { req: { ip: '8.8.8.8' }, payload: {} };
  for (const ad of ['GET /fb/api/durum', 'POST /fb/api/ayar', 'POST /fb/api/test', 'POST /fb/api/kurulum', 'POST /fb/api/simule']) {
    const r = await e.calistir(ad, JSON.parse(JSON.stringify(dis)));
    assert.equal(r.statusCode, 403, ad);
  }
});

test('test ucu: sesli kapalıyken anons reddedilir, telegram çalışır', async () => {
  const e = ortam(START);
  sirlar(e);
  await e.calistir('FB MOTOR');
  const a = await e.calistir('POST /fb/api/test', { ...yerel, payload: { kanal: 'anons' } });
  assert.equal(a.payload.ok, false);
  const t = await e.calistir('POST /fb/api/test', { ...yerel, payload: { kanal: 'telegram' } });
  await bekle(80);
  assert.equal(t.payload.ok, true);
  assert.equal(telegramlar(e).length, 1);
  assert.equal(anonslar(e).length, 0);
});

test('GET /fb: dış istek 403, yerelde HTML ekranı (text/html)', async () => {
  const e = ortam(START);
  const d = await e.calistir('GET /fb', { req: { ip: '8.8.8.8' } });
  assert.equal(d.statusCode, 403);
  const r = await e.calistir('GET /fb', { ...yerel });
  assert.match(String(r.payload), /FENERBAH/);
  assert.match(String(r.payload), /<html/i);
  assert.match(JSON.stringify(r.headers || {}).toLowerCase(), /text\/html/);
});

test('durum: tablo ve ligAdlari dolar (Süper Lig puan durumu)', async () => {
  const e = ortam(START - 5 * 3600e3);
  await e.calistir('FB MOTOR');
  const r = await e.calistir('GET /fb/api/durum', { ...yerel });
  assert.ok(r.payload.tablo && Array.isArray(r.payload.tablo['tur.1']), 'tablo[tur.1]');
  assert.ok(r.payload.tablo['tur.1'].some(t => String(t.takimId) === '436'));
  assert.ok(r.payload.ligAdlari && r.payload.ligAdlari['tur.1']);
});

test('tablo çekimi hata verirse ana akış bozulmaz, hata sayacı artmaz', async () => {
  const e = ortam(START - 5 * 3600e3);
  e.st.tabloHata = true;
  await e.calistir('FB MOTOR');
  const d = JSON.parse(realfs.readFileSync(e.dosya('fenerbahce-live/durum.json'), 'utf8'));
  assert.equal((d.hata && d.hata.sayi) || 0, 0, JSON.stringify(d.hata));
  const r = await e.calistir('GET /fb/api/durum', { ...yerel });
  assert.ok(r.payload.program.sonraki.length >= 1, 'program yine de görünmeli');
});
