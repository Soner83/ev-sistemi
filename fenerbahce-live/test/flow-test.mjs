// flow.json'un kendisini sınar: yapı, çakışma, güvenlik ve fonksiyon düğümlerinin gerçekten çalışması (sahte fs/ağ ile).
import { readFileSync, readdirSync, existsSync } from 'fs';
import { execFileSync } from 'child_process';
const kok = new URL('../../', import.meta.url).pathname, dir = new URL('../', import.meta.url).pathname;
execFileSync('node', [dir + 'build-flow.mjs'], { stdio: 'pipe' });
const flow = JSON.parse(readFileSync(dir + 'flow.json', 'utf8')), N = flow.nodes;
let gecti = 0, kaldi = 0;
const ok = (k, ad, a = '') => { if (k) { gecti++; console.log('  PASS  ' + ad + (a ? '  → ' + a : '')); } else { kaldi++; console.log('  FAIL  ' + ad + (a ? '  → ' + a : '')); } };

console.log('\n## A. Yapı ve izolasyon');
ok(N.length >= 14 && !flow.id && N.every((n) => !n.z), 'yeni, bağımsız sekme: sabit sekme kimliği yok (POST /flow ile YENİ sekme açılır)', N.length + ' düğüm');
ok(new Set(N.map((n) => n.id)).size === N.length && N.every((n) => /^fbl\d{13}$/.test(n.id)), 'düğüm kimlikleri tekil ve "fbl" önekli');
const kimler = new Set(N.map((n) => n.id)); const kopuk = N.flatMap((n) => (n.wires || []).flat()).filter((x) => !kimler.has(x));
ok(!kopuk.length, 'tüm bağlantılar var olan düğümlere gidiyor');
const digerId = new Set(), digerUrl = {};
for (const d of readdirSync(kok, { withFileTypes: true }).filter((x) => x.isDirectory() && x.name !== 'fenerbahce-live')) {
  const f = kok + d.name + '/flow.json'; if (!existsSync(f)) continue;
  try { const j = JSON.parse(readFileSync(f, 'utf8')); (j.nodes || []).forEach((n) => { digerId.add(n.id); if (n.type === 'http in') digerUrl[(n.method || '') + ' ' + n.url] = d.name; }); if (j.id) digerId.add(j.id); } catch (e) {}
}
ok(N.every((n) => !digerId.has(n.id)), 'mevcut sekmelerin hiçbir düğüm/sekme kimliğiyle çakışmıyor', digerId.size + ' mevcut kimlikle karşılaştırıldı');
const girisler = N.filter((n) => n.type === 'http in');
ok(girisler.every((n) => n.url.startsWith('/fenerbahce')), 'tüm http adresleri /fenerbahce altında', girisler.map((n) => n.method.toUpperCase() + ' ' + n.url).join(', '));
ok(girisler.every((n) => !digerUrl[(n.method || '') + ' ' + n.url]), 'mevcut hiçbir adresle çakışma yok');
const metin = JSON.stringify(flow);
ok(!/x-apisports-key['"]?\s*:\s*['"][A-Za-z0-9]{10,}/.test(metin) && !/\d{8,12}:[A-Za-z0-9_-]{35}/.test(metin), 'flow.json içinde API anahtarı / Telegram token yok');
const disAdres = [...new Set((metin.match(/hostname: '[^']+'/g) || []))];
ok(disAdres.length === 3 && disAdres.every((h) => /v3\.football\.api-sports\.io|api\.telegram\.org|127\.0\.0\.1/.test(h)), 'dış bağlantılar yalnız API-Football ve Telegram; evde yalnız mevcut /anons/api/gonder (127.0.0.1)', disAdres.join(' '));
ok(!/\/panel\/api|hardware\/reboot|\/api\/v1\/rest|PUT|DELETE/.test(metin.replace(/'PUT'|"PUT"/g, '')), 'iHost cihaz/yeniden başlatma/Cast API\'sine, PUT ve DELETE çağrısına hiç referans yok');
ok(/hedef: 'hepsi'/.test(metin), 'Nest anons hedefi HEPSİ');

console.log('\n## B. Fonksiyon düğümleri derleniyor ve çalışıyor (sahte fs, ağ kapalı)');
const AF = Object.getPrototypeOf(async function () {}).constructor;
const fn = N.filter((n) => n.type === 'function' && n.func);
let derlenen = 0; for (const n of fn) { try { new AF('msg', 'node', 'context', 'flow', 'global', 'http', 'https', 'fs', n.func); derlenen++; } catch (e) { console.log('   derleme hatası', n.name, e.message); } }
ok(derlenen === fn.length, 'tüm function düğümleri derleniyor', derlenen + '/' + fn.length);
function calistir(ad, msg, dosyalar = {}) {
  const n = N.find((x) => x.name === ad); const depo = Object.assign({}, dosyalar); const ctx = new Map(); const agCagri = [];
  const fs = { readFileSync: (p) => { const k = p.replace('/data/fenerbahce/', ''); if (k in depo) return depo[k]; throw new Error('ENOENT'); }, writeFileSync: (p, v) => { depo[p.replace('/data/fenerbahce/', '')] = v; }, renameSync: (a, b) => { depo[b.replace('/data/fenerbahce/', '')] = depo[a.replace('/data/fenerbahce/', '')]; delete depo[a.replace('/data/fenerbahce/', '')]; }, mkdirSync() {} };
  const yasak = { request() { agCagri.push('request'); throw new Error('AĞ KULLANILDI'); }, get() { agCagri.push('get'); throw new Error('AĞ KULLANILDI'); } };
  const context = { get: (k) => ctx.get(k), set: (k, v) => ctx.set(k, v) };
  const node = { status() {}, warn() {} };
  return new AF('msg', 'node', 'context', 'flow', 'global', 'http', 'https', 'fs', n.func)(msg, node, context, context, context, yasak, yasak, fs).then((r) => ({ r, depo, agCagri }));
}
const yerel = { req: { ip: '192.168.1.50' } }, dis = { req: { ip: '8.8.8.8' } };
let o = await calistir('FB motor', {});
ok(!o.agCagri.length && JSON.parse(o.depo['durum.json']).hata === 'API anahtarı girilmemiş', 'motor: anahtar yokken hiç ağ isteği yok, durumu yazar');
o = await calistir('FB motor', {}, { 'kimlik.json': JSON.stringify({ apiKey: 'A'.repeat(32) }), 'ayar.json': JSON.stringify({ aktif: false }) });
ok(!o.agCagri.length, 'motor: ana şalter kapalıyken ağ isteği yok');
o = await calistir('durum', { ...yerel });
ok(o.r.payload.kimlik && o.r.payload.kimlik.apiKey === false && o.r.payload.turler.length === 11 && o.r.payload.api.limit === 100, 'durum API: boş kurulumda doğru özet', 'limit=' + o.r.payload.api.limit);
o = await calistir('durum', { ...yerel }, { 'kimlik.json': JSON.stringify({ apiKey: 'S'.repeat(32), telegramToken: '123456:' + 'T'.repeat(35), chatId: '5' }) });
ok(!JSON.stringify(o.r.payload).includes('SSSS') && !JSON.stringify(o.r.payload).includes('TTTTT') && o.r.payload.kimlik.chatId === true, 'durum API: anahtar ve token ASLA döndürülmez (yalnız var/yok)');
o = await calistir('anahtar kaydet', { ...dis, payload: { apiKey: 'A'.repeat(32) } });
ok(o.r.statusCode === 403 && !o.depo['kimlik.json'], 'anahtar yazma: dış ağdan 403, dosya yazılmaz');
o = await calistir('anahtar kaydet', { ...yerel, payload: { apiKey: 'kısa' } });
ok(o.r.statusCode === 400, 'anahtar yazma: geçersiz biçim reddedilir');
o = await calistir('anahtar kaydet', { ...yerel, payload: { apiKey: 'a1b2c3d4'.repeat(4), telegramToken: '123456789:' + 'x'.repeat(35) } });
ok(o.r.payload.ok && o.r.payload.kimlik.apiKey && o.r.payload.kimlik.telegramToken && !JSON.stringify(o.r.payload).includes('a1b2c3d4'), 'anahtar yazma: yerel ağdan kaydeder, yanıtta değer yok', 'dosya içeriği: ' + Object.keys(o.depo).join(','));
o = await calistir('ayar kaydet', { ...yerel, payload: { ses: false, limit: 5, turler: { sari: { ses: false, telefon: true } } } });
ok(o.r.payload.ok && o.r.payload.ayar.ses === false && o.r.payload.ayar.turler.sari.ses === false && o.r.payload.ayar.limit === 100, 'ayar kaydet: anahtarlar kaydedilir; limit buradan değiştirilemez');
o = await calistir('ayar kaydet', { ...dis, payload: { ses: false } });
ok(o.r.statusCode === 403, 'ayar kaydet: dış ağdan 403');
o = await calistir('test bildirimi', { ...yerel, payload: { kanal: 'telegram' } });
ok(o.r.payload.ok === false && o.r.payload.hata === 'Telegram bağlı değil' && !o.agCagri.length, 'test: Telegram bağlı değilken gönderilmez');
o = await calistir('telegram bağla', { ...yerel });
ok(o.r.statusCode === 400 && !o.agCagri.length, 'telegram bağla: token yokken ağa gitmez');

console.log('\n## C. Motor düğümü uçtan uca (sahte HTTPS/HTTP: gerçek ağ yok, sahte saat 23:40 TR)');
{
  const { EventEmitter } = await import('events');
  const { item, FB, GS } = await import('./sahte-veri.mjs');
  const istekler = [];
  const sahteAg = (cevap) => ({
    get(o, cb) { return this.request(o, cb, 'GET'); },
    request(o, cb, yontem) {
      const q = new EventEmitter(); let govde = '';
      q.end = (b) => { govde = b || ''; setImmediate(() => { const c = cevap(o, yontem || o.method, govde); istekler.push({ host: o.hostname, path: o.path, yontem: yontem || o.method, basliklar: o.headers || {}, govde }); const r = new EventEmitter(); r.statusCode = c.kod; r.headers = c.basliklar || {}; cb(r); r.emit('data', JSON.stringify(c.json)); r.emit('end'); }); };
      if ((yontem || o.method) === 'GET') q.end(); q.destroy = () => {};
      return q;
    },
  });
  const KICK = Date.parse('2026-12-12T23:10:00+03:00'), FIXED = Date.parse('2026-12-12T23:40:00+03:00');
  const kimlik = { apiKey: 'k'.repeat(32), telegramToken: '123456789:' + 'Z'.repeat(35), chatId: '777' };
  const baslangic = () => ({ 'kimlik.json': JSON.stringify(kimlik),
    'durum.json': JSON.stringify(Object.assign(JSON.parse(JSON.stringify({ takvim: { gelecek: [{ id: 9001, tarih: KICK, kod: 'NS', lig: { id: 203, ad: 'Süper Lig', sezon: 2026, tur: 'R16' }, rakip: { id: 645, ad: 'Galatasaray' }, fbEv: true, skor: { fb: 0, rakip: 0 } }], gecmis: [], guncelleme: FIXED - 3600e3, gun: '2026-12-12' }, maclar: { 9001: { id: 9001, kod: '1H', dk: 28, skor: { fb: 0, rakip: 0 }, gorulen: [], bitti: false } }, hatirlatildi: { 9001: true }, sonSorgu: 0 })), { butce: { gun: '2026-12-12', kullanilan: 10, limit: 100, sunucuKalan: null, log: [], dun: 0, aralik: null } })) });
  const cevap = (mac) => (o, yontem, govde) => {
    if (o.hostname === 'v3.football.api-sports.io') return { kod: 200, basliklar: { 'x-ratelimit-requests-remaining': '89', 'x-ratelimit-requests-limit': '100' }, json: { errors: [], response: [mac] } };
    if (o.hostname === 'api.telegram.org') return { kod: 200, json: { ok: true } };
    if (o.hostname === '127.0.0.1') return { kod: 200, json: { ok: true, sonuc: [] } };
    return { kod: 500, json: {} };
  };
  const RealDate = Date;
  class Sahte extends RealDate { constructor(...a) { a.length ? super(...a) : super(FIXED); } static now() { return FIXED; } }
  async function motor(dosyalar, mac) {
    const n = N.find((x) => x.name === 'FB motor'), depo = Object.assign({}, dosyalar), ctx = new Map(), ag = sahteAg(cevap(mac)); istekler.length = 0;
    const fs = { readFileSync: (p) => { const k = p.replace('/data/fenerbahce/', ''); if (k in depo) return depo[k]; throw new Error('ENOENT'); }, writeFileSync: (p, v) => { depo[p.replace('/data/fenerbahce/', '')] = v; }, renameSync: (a, b) => { depo[b.replace('/data/fenerbahce/', '')] = depo[a.replace('/data/fenerbahce/', '')]; }, mkdirSync() {} };
    const context = { get: (k) => ctx.get(k), set: (k, v) => ctx.set(k, v) };
    globalThis.Date = Sahte;
    try { await new AF('msg', 'node', 'context', 'flow', 'global', 'http', 'https', 'fs', n.func)({}, { status() {}, warn(x) { console.log('   WARN', x); } }, context, context, context, ag, ag, fs); } finally { globalThis.Date = RealDate; }
    return depo;
  }
  // 23:40 → gece. Fenerbahçe golü: sesli anons (hedef hepsi) + telefon sesli bildirim
  const golMac = item({ id: 9001, tarih: KICK, kod: '1H', dk: 30, golFb: 1, golRk: 0, olaylar: [{ time: { elapsed: 30, extra: null }, team: FB, player: { name: 'Edin Dzeko' }, type: 'Goal', detail: 'Normal Goal' }] });
  let depo = await motor(baslangic(), golMac);
  const api = istekler.find((x) => x.host === 'v3.football.api-sports.io'), an = istekler.find((x) => x.host === '127.0.0.1'), tg = istekler.find((x) => x.host === 'api.telegram.org');
  ok(api && api.basliklar['x-apisports-key'] === kimlik.apiKey && /fixtures\?id=9001/.test(api.path), 'API isteği doğru adres ve anahtar başlığıyla gitti', api && api.path);
  ok(an && an.path === '/anons/api/gonder' && JSON.parse(an.govde).hedef === 'hepsi' && /^Goooool! Goooool! Fenerbahçe! Fenerbahçe 1, Galatasaray 0\.$/.test(JSON.parse(an.govde).metin), 'gece 23:40 FB golü: Nest anonsu HEPSİ hedefiyle, GOOOL efektli metinle gitti', an && JSON.parse(an.govde).metin);
  const tgG = tg && JSON.parse(tg.govde);
  ok(tg && tg.path === '/bot' + kimlik.telegramToken + '/sendMessage' && tgG.chat_id === '777' && tgG.disable_notification === false && /GOOOL.*Edin Dzeko/s.test(tgG.text), 'Telegram: sohbet kimliği doğru, gol bildirimi SESLİ (gece olsa da)', tgG && tgG.text.replace(/\n/g, ' | '));
  const d1 = JSON.parse(depo['durum.json']);
  ok(d1.butce.kullanilan === 11 && d1.butce.sunucuKalan === 89, 'sayaç 10→11, sunucu başlığındaki kalan (89) kaydedildi', `kullanılan=${d1.butce.kullanilan}, kalan=${d1.butce.sunucuKalan}`);
  ok(!JSON.stringify(d1).includes(kimlik.apiKey) && !JSON.stringify(d1).includes(kimlik.telegramToken), 'durum dosyasında anahtar/token yok');
  // aynı dakikada motor tekrar çalışırsa: yeni istek ve anons yok
  depo = await motor(depo, golMac);
  ok(istekler.length === 0, 'hemen ardından çalışınca (aralık dolmadan) hiç istek/anons yok', istekler.length + ' istek');
  // sarı kart gece: hoparlör SUSAR, Telegram SESSİZ bildirim
  const sariMac = item({ id: 9001, tarih: KICK, kod: '1H', dk: 31, golFb: 1, golRk: 0, olaylar: golMac.events.concat([{ time: { elapsed: 31, extra: null }, team: GS, player: { name: 'M. Icardi' }, type: 'Card', detail: 'Yellow Card' }]) });
  const dd = JSON.parse(depo['durum.json']); dd.sonSorgu = 0; depo['durum.json'] = JSON.stringify(dd);
  depo = await motor(depo, sariMac);
  const tg2 = istekler.find((x) => x.host === 'api.telegram.org'), an2 = istekler.find((x) => x.host === '127.0.0.1');
  ok(!an2 && tg2 && JSON.parse(tg2.govde).disable_notification === true && /Sarı kart/.test(JSON.parse(tg2.govde).text), 'gece sarı kart: hoparlör susar, Telegram sessiz bildirim olarak düşer');
  const gec = JSON.parse(depo['durum.json']).gecmis;
  ok(gec[0].ses === 'gece sessiz' && gec[0].telefon === 'gitti (sessiz)', 'bildirim geçmişine doğru yazıldı', gec[0].ses + ' / ' + gec[0].telefon);
}

console.log(`\n===== akış testi: ${gecti} geçti, ${kaldi} kaldı =====`);
process.exit(kaldi ? 1 : 0);
