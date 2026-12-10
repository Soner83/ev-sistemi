// FENERBAHÇE LIVE (Node-RED sekmesi, YENİ ve BAĞIMSIZ): API-Football ile Fenerbahçe maçlarını takip eder,
// Nest hoparlörlerinden (mevcut /anons/api/gonder) ve Telegram'dan bildirir. Yönetim ekranı: /fenerbahce
//
//   node build-flow.mjs                 → yalnız flow.json üretir (DEPLOY ETMEZ, hiçbir yere bağlanmaz)
//   node build-flow.mjs yukle --onayli  → kullanıcı onayından sonra: iHost Node-RED'e YENİ sekme olarak yükler
//
// Mevcut sekmelere dokunmaz: yalnız yeni sekme eklenir (POST /flow). Güncelleme için tab-id.txt oluşur (PUT /flow/<id>).
// Anahtarlar flow.json'a GİRMEZ; iHost'ta /data/fenerbahce/kimlik.json içinde (yalnız yönetim ekranından yazılır).
import { readFileSync, writeFileSync, existsSync } from 'fs';
const here = new URL('./', import.meta.url);
const tabDosya = new URL('tab-id.txt', here);
const TAB = existsSync(tabDosya) ? readFileSync(tabDosya, 'utf8').trim() : '';
const YUKLE = process.argv.includes('yukle');
const ONAYLI = process.argv.includes('--onayli');
const NR = 'http://192.168.1.112:1880';
const CEKIRDEK = readFileSync(new URL('cekirdek.js', here), 'utf8');
const nodes = []; let sira = 0;
const id = () => 'fbl' + String(++sira).padStart(13, '0');
const add = (n) => { n.id = n.id || id(); if (TAB) n.z = TAB; nodes.push(n); return n.id; };
const LIBS = [{ var: 'http', module: 'http' }, { var: 'https', module: 'https' }, { var: 'fs', module: 'fs' }];

// Her function düğümünün başına eklenen ortak parça: dosyalar, yerel ağ denetimi, JSON yanıt başlığı
const ORTAK = String.raw`
const DIR = '/data/fenerbahce';
const oku = (f, v) => { try { return JSON.parse(fs.readFileSync(DIR + '/' + f, 'utf8')); } catch (e) { return v; } };
const yaz = (f, o, gizli) => { fs.mkdirSync(DIR, { recursive: true }); const t = DIR + '/' + f + '.tmp'; fs.writeFileSync(t, JSON.stringify(o), { mode: gizli ? 0o600 : 0o644 }); fs.renameSync(t, DIR + '/' + f); };
const yerelMi = (msg) => /^(127\.0\.0\.1|::1|192\.168\.1\.\d+)$/.test(String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '').replace(/^::ffff:/, ''));
const oku3 = () => ({ durum: Object.assign(bosDurum(), oku('durum.json', {})), ayar: ayarBirlestir(oku('ayar.json', {})), kimlik: oku('kimlik.json', {}) });
const gizle = (s, k) => { s = String(s); for (const x of [k.apiKey, k.telegramToken]) if (x) s = s.split(x).join('***'); return s; };
const tgYolla = (k, metin, sessiz) => new Promise((ok) => {
  const g = JSON.stringify({ chat_id: k.chatId, text: String(metin).slice(0, 3900), disable_notification: !!sessiz });
  const q = https.request({ hostname: 'api.telegram.org', path: '/bot' + k.telegramToken + '/sendMessage', method: 'POST', timeout: 12000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(g) } }, (r) => { let b = ''; r.on('data', (d) => b += d); r.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch (e) {} ok(j.ok ? { ok: true } : { ok: false, hata: gizle(j.description || ('HTTP ' + r.statusCode), k) }); }); });
  q.on('error', (e) => ok({ ok: false, hata: gizle(e.message, k) })); q.on('timeout', () => { q.destroy(); ok({ ok: false, hata: 'zaman aşımı' }); }); q.end(g);
});
const anonsYolla = (metin) => new Promise((ok) => {
  const g = JSON.stringify({ metin: String(metin).slice(0, 180), hedef: 'hepsi' }); // hedef: HEPSİ (kullanıcı kararı)
  const q = http.request({ hostname: '127.0.0.1', port: 1880, path: '/anons/api/gonder', method: 'POST', timeout: 25000, headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(g) } }, (r) => { let b = ''; r.on('data', (d) => b += d); r.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch (e) {} ok({ ok: r.statusCode === 200 && j.ok !== false, kod: r.statusCode, hata: j.hata || (j.sonuc && JSON.stringify(j.sonuc).slice(0, 80)) }); }); });
  q.on('error', (e) => ok({ ok: false, hata: e.message })); q.on('timeout', () => { q.destroy(); ok({ ok: false, hata: 'zaman aşımı' }); }); q.end(g);
});
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
`;
const jsonRes = (y) => add({ type: 'http response', name: 'json', statusCode: '', headers: {}, x: 700, y, wires: [] });
const ret403 = "if (!yerelMi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'izin yok' }; return msg; }\n";

// 1) MOTOR: 20 sn'de bir çalışır. API anahtarı yoksa hiçbir dış istek yapmaz.
{
  const fn = add({ type: 'function', name: 'FB motor', libs: LIBS, outputs: 0, timeout: 0, x: 380, y: 60, func: CEKIRDEK + ORTAK + String.raw`
const simdi = Date.now();
if (context.get('calisiyor') && simdi - context.get('calisiyor') < 5 * 60e3) return null; // önceki adım sürüyorsa üst üste binme
context.set('calisiyor', simdi);
try {
  const S = oku3();
  const io = {
    api: (yol, q) => new Promise((ok) => {
      const p = '/' + yol + '?' + Object.keys(q).map((a) => a + '=' + encodeURIComponent(q[a])).join('&');
      const r = https.get({ hostname: 'v3.football.api-sports.io', path: p, timeout: 15000, headers: { 'x-apisports-key': S.kimlik.apiKey } }, (res) => {
        let b = ''; res.on('data', (d) => b += d); res.on('end', () => { let j = null; try { j = JSON.parse(b); } catch (e) {} ok({ kod: res.statusCode, basliklar: res.headers, govde: j }); });
      });
      r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); r.on('error', (e) => ok({ agHatasi: true, hata: gizle(e.message, S.kimlik) }));
    }),
    anons: anonsYolla,
    telegram: (m, sessiz) => tgYolla(S.kimlik, m, sessiz),
    bekle: (ms) => new Promise((ok) => setTimeout(ok, ms)),
    kaydet: (s) => { try { yaz('durum.json', s.durum); } catch (e) { node.warn('durum yazılamadı: ' + e.message); } },
  };
  const s = await adim(S, simdi, io);
  io.kaydet(S);
  node.status({ fill: S.durum.hata ? 'red' : (S.durum.ag.son === 'ok' ? 'green' : 'yellow'), shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + ' · ' + s + ' · API ' + (S.durum.butce ? S.durum.butce.kullanilan + '/' + S.durum.butce.limit : '-') });
} catch (e) { node.warn('FB motor: ' + e.message); node.status({ fill: 'red', shape: 'ring', text: String(e.message).slice(0, 40) }); }
finally { context.set('calisiyor', 0); }
return null;` });
  add({ type: 'inject', name: '20 sn', props: [], repeat: '20', crontab: '', once: true, onceDelay: '30', topic: '', x: 150, y: 60, wires: [[fn]] });
}
// 2) Yönetim ekranı
{
  const html = readFileSync(new URL('sayfa.html', here), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 700, y: 120, wires: [] });
  const fn = add({ type: 'function', name: 'FENERBAHÇE LIVE sayfası', outputs: 1, x: 400, y: 120, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /fenerbahce', url: '/fenerbahce', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 120, wires: [[fn]] });
}
// 3) Durum (yalnız dosya okur; API'ye istek atmaz, anahtarları döndürmez)
{
  const res = jsonRes(180);
  const fn = add({ type: 'function', name: 'durum', libs: LIBS, outputs: 1, x: 400, y: 180, wires: [[res]], func: CEKIRDEK + ORTAK + 'msg.payload = ozet(oku3(), Date.now());\nreturn msg;' });
  add({ type: 'http in', name: 'GET /fenerbahce/api/durum', url: '/fenerbahce/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 190, y: 180, wires: [[fn]] });
}
// 4) Ayarlar (ses/telefon/tür anahtarları)
{
  const res = jsonRes(240);
  const fn = add({ type: 'function', name: 'ayar kaydet', libs: LIBS, outputs: 1, x: 400, y: 240, wires: [[res]], func: CEKIRDEK + ORTAK + ret403 + String.raw`
const mevcut = ayarBirlestir(oku('ayar.json', {}));
const yeni = ayarBirlestir(Object.assign({}, mevcut, msg.payload || {}, { limit: mevcut.limit }));
yaz('ayar.json', yeni);
msg.payload = { ok: true, ayar: yeni };
return msg;` });
  add({ type: 'http in', name: 'POST /fenerbahce/api/ayar', url: '/fenerbahce/api/ayar', method: 'post', upload: false, swaggerDoc: '', x: 190, y: 240, wires: [[fn]] });
}
// 5) Anahtarlar (yalnız yerel ağdan yazılır; hiçbir yanıtta geri dönmez)
{
  const res = jsonRes(300);
  const fn = add({ type: 'function', name: 'anahtar kaydet', libs: LIBS, outputs: 1, x: 400, y: 300, wires: [[res]], func: CEKIRDEK + ORTAK + ret403 + String.raw`
const b = msg.payload || {}, k = oku('kimlik.json', {});
if (b.apiKey !== undefined) { if (!/^[A-Za-z0-9]{16,64}$/.test(String(b.apiKey))) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'API anahtarı biçimi geçersiz' }; return msg; } k.apiKey = String(b.apiKey); }
if (b.telegramToken !== undefined) { if (!/^\d{6,12}:[A-Za-z0-9_-]{30,50}$/.test(String(b.telegramToken))) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'Telegram token biçimi geçersiz (123456:ABC… olmalı)' }; return msg; } k.telegramToken = String(b.telegramToken); delete k.chatId; }
yaz('kimlik.json', k, true);
msg.payload = { ok: true, kimlik: { apiKey: !!k.apiKey, telegramToken: !!k.telegramToken, chatId: !!k.chatId } };
return msg;` });
  add({ type: 'http in', name: 'POST /fenerbahce/api/kimlik', url: '/fenerbahce/api/kimlik', method: 'post', upload: false, swaggerDoc: '', x: 190, y: 300, wires: [[fn]] });
}
// 6) Telegram bağlama: botun aldığı son mesajdan sohbet kimliğini bulur
{
  const res = jsonRes(360);
  const fn = add({ type: 'function', name: 'telegram bağla', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 360, wires: [[res]], func: CEKIRDEK + ORTAK + ret403 + String.raw`
const k = oku('kimlik.json', {});
if (!k.telegramToken) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'Önce bot token\'ını kaydedin' }; return msg; }
const j = await new Promise((ok) => { const q = https.get({ hostname: 'api.telegram.org', path: '/bot' + k.telegramToken + '/getUpdates?limit=20', timeout: 12000 }, (r) => { let b = ''; r.on('data', (d) => b += d); r.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok(null); } }); }); q.on('error', () => ok(null)); q.on('timeout', () => { q.destroy(); ok(null); }); });
if (!j || !j.ok) { msg.statusCode = 502; msg.payload = { ok: false, hata: j ? gizle(j.description || 'Telegram hatası', k) : 'Telegram\'a ulaşılamadı' }; return msg; }
const m = (j.result || []).map((u) => u.message).filter((x) => x && x.chat && x.chat.type === 'private').pop();
if (!m) { msg.statusCode = 404; msg.payload = { ok: false, hata: 'Bot henüz mesaj almadı. Telegram\'da botunuzu açıp /start yazın, sonra tekrar deneyin.' }; return msg; }
k.chatId = String(m.chat.id); yaz('kimlik.json', k, true);
const r = await tgYolla(k, '✅ FENERBAHÇE LIVE bağlandı. Maç bildirimleri bu sohbete gelecek.', false);
msg.payload = r.ok ? { ok: true } : { ok: false, hata: r.hata };
return msg;` });
  add({ type: 'http in', name: 'POST /fenerbahce/api/telegram-bagla', url: '/fenerbahce/api/telegram-bagla', method: 'post', upload: false, swaggerDoc: '', x: 210, y: 360, wires: [[fn]] });
}
// 7) Test bildirimi (yalnız yönetim ekranındaki düğmeyle; gerçek anons/Telegram gönderir)
{
  const res = jsonRes(420);
  const fn = add({ type: 'function', name: 'test bildirimi', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 420, wires: [[res]], func: CEKIRDEK + ORTAK + ret403 + String.raw`
const k = oku('kimlik.json', {}), kanal = (msg.payload || {}).kanal;
let r;
if (kanal === 'anons') r = await anonsYolla('Fenerbahçe Live deneme anonsu.');
else if (kanal === 'telegram') r = (k.telegramToken && k.chatId) ? await tgYolla(k, '🧪 FENERBAHÇE LIVE deneme mesajı', false) : { ok: false, hata: 'Telegram bağlı değil' };
else r = { ok: false, hata: 'geçersiz kanal' };
msg.payload = r.ok ? { ok: true } : { ok: false, hata: r.hata || 'gönderilemedi' };
return msg;` });
  add({ type: 'http in', name: 'POST /fenerbahce/api/test', url: '/fenerbahce/api/test', method: 'post', upload: false, swaggerDoc: '', x: 190, y: 420, wires: [[fn]] });
}

const flow = { label: 'FENERBAHÇE LIVE', info: 'Fenerbahçe canlı maç takibi: API-Football → Nest anonsu + Telegram. Yönetim: /fenerbahce. Kaynak: fenerbahce-live', nodes };
if (TAB) flow.id = TAB;
writeFileSync(new URL('flow.json', here), JSON.stringify(flow, null, 1));
console.log('flow.json:', nodes.length, 'düğüm (yalnız dosya yazıldı)');
if (YUKLE) {
  if (!ONAYLI) { console.log('DURDU: yükleme için kullanıcı onayı gerekir → node build-flow.mjs yukle --onayli'); process.exit(2); }
  const tok = readFileSync(new URL('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt', import.meta.url), 'utf8').trim();
  const r = await fetch(NR + (TAB ? '/flow/' + TAB : '/flow'), { method: TAB ? 'PUT' : 'POST', headers: { 'content-type': 'application/json', 'x-otomasyon-token': tok, 'Node-RED-Deployment-Type': 'flows' }, body: JSON.stringify(flow) });
  const g = await r.text(); console.log('Node-RED:', r.status, g.slice(0, 200));
  if (r.ok && !TAB) { writeFileSync(tabDosya, JSON.parse(g).id); console.log('sekme id:', JSON.parse(g).id); }
}
