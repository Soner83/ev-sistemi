// Bağlantı İzleme "kontrol" düğümünün uyarı/anons mantığı testi (canlıya dokunmaz).
// Çalıştır:  node build-flow.mjs && node test-uyari.mjs
// flow.json içindeki 'kontrol' fonksiyonunu sahte saat, sahte cihaz listesi ve sahte http/fs/dns ile dakika dakika çalıştırır.
import { readFileSync } from 'fs';
import vm from 'vm';

const flow = JSON.parse(readFileSync(new URL('./flow.json', import.meta.url), 'utf8'));
const kod = flow.nodes.find((n) => n.type === 'function' && n.name === 'kontrol').func;
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// 2026-12-11 12:00 İstanbul = 09:00 UTC (gündüz; anons saatleri 08–23 içinde)
const BAS = Date.UTC(2026, 11, 11, 9, 0, 0);
let NOW = BAS;
class SahteDate extends Date {
  constructor(...a) { if (a.length) super(...a); else super(NOW); }
  static now() { return NOW; }
}

function kos(senaryo, dakika) {
  NOW = BAS;
  const dosyalar = {}; const ctx = {}; const anonslar = [];
  const context = { get: (k) => ctx[k], set: (k, v) => { ctx[k] = v; } };
  const node = { warn() {}, status() {} };
  const fs = {
    readFileSync: (f) => { if (f in dosyalar) return dosyalar[f]; const e = new Error('yok'); e.code = 'ENOENT'; throw e; },
    writeFileSync: (f, v) => { dosyalar[f] = v; },
    mkdirSync: () => {},
  };
  let liste = [];
  const http = {
    get: (o, cb) => {
      const r = { on: () => r, destroy: () => {} };
      setImmediate(() => cb({ on: (ev, f) => { if (ev === 'data') f(JSON.stringify({ data: { device_list: liste } })); if (ev === 'end') f(); } }));
      return r;
    },
    request: (o, cb) => {
      const q = { on: () => q, destroy: () => {}, end: (g) => { anonslar.push({ t: NOW, metin: JSON.parse(g).metin }); setImmediate(() => cb({ resume() {}, on: (ev, f) => { if (ev === 'end') f(); } })); } };
      return q;
    },
  };
  const dns = { resolve4: (h, cb) => cb(null, ['1.1.1.1']) };
  const fn = new AsyncFunction('context', 'node', 'fs', 'http', 'dns', 'Date', 'msg', kod);
  return (async () => {
    for (let dk = 0; dk <= dakika; dk++) {
      NOW = BAS + dk * 60000;
      liste = senaryo(dk);
      await fn(context, node, fs, http, dns, SahteDate, {});
    }
    return anonslar;
  })();
}

const sensor = (ad, sn, acik) => ({ serial_number: sn, name: ad, online: acik, display_category: 'sensor', state: { battery: { battery: 100 } } });
const lamba = (ad, sn, acik) => ({ serial_number: sn, name: ad, online: acik, display_category: 'light', state: {} });
const sayi = (a, re) => a.filter((x) => re.test(x.metin)).length;
let hata = 0;
const dogru = (ad, kosul, bilgi) => { console.log((kosul ? 'GEÇTİ  ' : 'KALDI  ') + ad + ' ' + (bilgi || '')); if (!kosul) hata++; };

// S1: pencere sensörü sürekli titriyor: 12 dk kopuk, 2 dk bağlı (6 saat). Hiç anons OLMAMALI.
{
  const a = await kos((dk) => [sensor('🌙 O. PENCERESİ', 'p1', dk % 14 >= 12), lamba('💡 HOL', 'l1', true)], 360);
  dogru('S1 titreyen pencere sensörü 6 saatte anons yapmaz', a.length === 0, JSON.stringify(a.map((x) => x.metin)));
}
// S2: pencere sensörü 5 saat boyunca sürekli kopuk: 1 kez (90 dk sonra) anons, tekrar yok.
{
  const a = await kos((dk) => [sensor('🌙 M. PENCERESİ', 'p2', dk < 10), lamba('💡 HOL', 'l1', true)], 300);
  const n = sayi(a, /pencere/i);
  dogru('S2 sürekli kopuk pencere sensörü tam 1 kez anons', n === 1, 'anons=' + n);
  const ilk = a.find((x) => /pencere/i.test(x.metin));
  dogru('S2 ilk anons en az 85 dk sonra', ilk && (ilk.t - BAS) / 60000 >= 85, ilk ? Math.round((ilk.t - BAS) / 60000) + ' dk' : 'yok');
}
// S3: sıradan lamba 15 dk kopuk kalıp geri gelir: 1 kez anons (10 dk eşiği korunur).
{
  const a = await kos((dk) => [lamba('💡 MUTFAK', 'l2', !(dk >= 20 && dk < 35))], 120);
  dogru('S3 lamba 15 dk kopuk → 1 anons', sayi(a, /mutfak/i) === 1, 'anons=' + sayi(a, /mutfak/i));
}
// S4: lamba 12 dk kopuk 2 dk bağlı titrer (6 saat): cihaz başına en çok 3 anons (en az 2 saatte bir).
{
  const a = await kos((dk) => [lamba('💡 YEMEK ODASI', 'l3', dk % 14 >= 12)], 360);
  const n = sayi(a, /yemek/i);
  dogru('S4 titreyen lamba 6 saatte en çok 3 anons', n >= 1 && n <= 3, 'anons=' + n);
}
// S5: arka arkaya iki ayrı anons en az 30 dk arayla.
{
  const a = await kos((dk) => [lamba('💡 MUTFAK', 'l2', dk < 20 || dk >= 200), lamba('💡 HOL', 'l1', dk < 100 || dk >= 300)], 320);
  let ok = true; for (let i = 1; i < a.length; i++) if (a[i].t - a[i - 1].t < 29 * 60000) ok = false;
  dogru('S5 anonslar arası ≥30 dk', ok && a.length >= 2, 'anons=' + a.length);
}
console.log(hata ? '\n' + hata + ' TEST KALDI' : '\nTÜM TESTLER GEÇTİ');
process.exit(hata ? 1 : 0);
