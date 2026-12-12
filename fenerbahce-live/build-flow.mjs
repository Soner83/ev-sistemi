import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { adimlar } from './test/simulator.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const FB_HTML = readFileSync(join(ROOT, 'ekran', 'fb.html'), 'utf8');
const FB_GOLJS = readFileSync(join(ROOT, 'ekran', 'gol.js'), 'utf8');
const TAB = 'fb7a1e0000000000';
const LIBS = [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }, { var: 'https', module: 'https' }];
const exportNames = source => [...source.matchAll(/^export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([\w$]+)/gm)].map(m => m[1]);
function packageModule(file, name = file.replace(/-([a-z])/g, (_, c) => c.toUpperCase())) {
  const source = readFileSync(join(ROOT, 'src', `${file}.mjs`), 'utf8');
  const names = exportNames(source);
  const body = source
    .replace(/^import\s+\{([^}]+)\}\s+from\s+'node:fs';?\s*$/gm, 'const {$1} = fs;')
    .replace(/^import\s+\{([^}]+)\}\s+from\s+'node:path';?\s*$/gm, 'const {$1} = path;')
    .replace(/^import\s+.*;\s*$/gm, '')
    .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');
  return `const ${name} = (() => {\n${body}\nreturn { ${names.join(', ')} };\n})();`;
}
const SIMULATED_STEPS = JSON.stringify(adimlar());
const COMMON = `
const path = { join: (...p) => { const s = p.join('/').split(String.fromCharCode(92)).join('/'); return (s.startsWith('/') ? '/' : '') + s.split('/').filter(Boolean).join('/'); }, dirname: p => p.slice(0, p.lastIndexOf('/')) || '.' };
${[['ayar','ayar'], ['metin','metin'], ['bildirim','bildirim'], ['kaynak-espn','kaynakEspn'], ['motor','motor'], ['tahmin','tahmin']].map(([f,n]) => packageModule(f,n)).join('\n')}
const { VARSAYILAN, izinli } = ayar;
const { anonsMetni } = metin;
const { olustur: bildirimOlustur } = bildirim;
const { kaynak, takimProgrami, canliMac, puanDurumu } = kaynakEspn;
const { farkla, maclariPenceresi } = motor;
const { tahminiTablo } = tahmin;
const fbFetch = (url, options = {}, redirects = 0) => new Promise((resolve, reject) => {
  let target; try { target = new URL(url); } catch (e) { reject(e); return; }
  const client = target.protocol === 'https:' ? https : http;
  const req = client.request(target, { method: options.method || 'GET', headers: options.headers || {}, timeout: 15000 }, res => {
    if ([301,302,303,307,308].includes(res.statusCode) && res.headers.location && redirects < 3) {
      res.resume(); const next = new URL(res.headers.location, target).toString(); resolve(fbFetch(next, options, redirects + 1)); return;
    }
    let body = ''; res.setEncoding('utf8'); res.on('data', chunk => body += chunk); res.on('end', () => resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300, json: () => JSON.parse(body), text: () => body }));
  });
  req.on('timeout', () => req.destroy(new Error('zaman asimi'))); req.on('error', reject); if (options.body) req.write(options.body); req.end();
});
kaynak.fetch = fbFetch;
const fbNotify = () => bildirim.olustur({ anonsUrl: 'http://127.0.0.1:1880/anons/api/gonder', telegramTokenDosya: '/data/fenerbahce-live/gizli/telegram-token.txt', telegramSohbetDosya: '/data/fenerbahce-live/gizli/telegram-chat-id.txt', kuru: false, fetch: fbFetch });
const FB_DIR = '/data/fenerbahce-live';
const FB_STEPS = ${SIMULATED_STEPS};
function fbRead(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function fbWrite(file, value) { const tmp = file + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(value, null, 2), { encoding: 'utf8', mode: 0o600 }); fs.renameSync(tmp, file); }
function fbLocal(msg) { const ip = String(msg.req?.ip || msg.req?.socket?.remoteAddress || '').replace(/^::ffff:/, ''); return ip === '127.0.0.1' || ip === '::1' || /^192\\.168\\.1\\.\\d{1,3}$/.test(ip); }
function fbDeny(msg) { msg.statusCode = 403; msg.headers = { 'content-type': 'application/json' }; msg.payload = { ok: false, hata: 'yerel erisim gerekli' }; return msg; }
function fbSend(olay, izin, notifier, ayar) {
  const rendered = metin.anonsMetni(olay);
  if (izin.anons) notifier.anonsGonder(rendered.anons, ayar.anonsHedef).catch(e => node.warn(String(e)));
  if (izin.telefon) notifier.telegramGonder(rendered.telegram).catch(e => node.warn(String(e)));
}
`;

let seq = 0;
const id = () => 'fb7a1e' + String(++seq).padStart(10, '0');
const nodes = [];
function add(type, name, x, y, extra = {}) { const node = { id: id(), z: TAB, type, name, x, y, ...extra }; nodes.push(node); return node.id; }
function response(y) { return add('http response', 'JSON yaniti', 780, y, { statusCode: '', headers: {}, wires: [] }); }
function endpoint(method, url, y, code) {
  const res = response(y), fn = add('function', `${method.toUpperCase()} ${url}`, 520, y, { libs: LIBS, outputs: 1, timeout: 0, wires: [[res]], func: COMMON + code });
  add('http in', `${method.toUpperCase()} ${url}`, 180, y, { url, method, upload: false, swaggerDoc: '', wires: [[fn]] });
}

const motorCode = String.raw`
let fbLockAcquired = false;
try {
  const now = Date.now(), lock = flow.get('mesgul');
  if (lock && now - lock < 300000) return null;
  flow.set('mesgul', now);
  fbLockAcquired = true;
  const ayarFile = path.join(FB_DIR, 'ayar.json'), durumFile = path.join(FB_DIR, 'durum.json'), programFile = path.join(FB_DIR, 'program.json'), temelFile = path.join(FB_DIR, 'temel.json');
  fs.mkdirSync(FB_DIR, { recursive: true });
  let ayar = fbRead(ayarFile, null);
  if (!ayar) { ayar = { ...VARSAYILAN, sesli: false }; fbWrite(ayarFile, ayar); }
  ayar = { ...VARSAYILAN, ...ayar, anonsHedef: ['ust', 'alt', 'hepsi'].includes(ayar.anonsHedef) ? ayar.anonsHedef : VARSAYILAN.anonsHedef, turler: { ...VARSAYILAN.turler, ...(ayar.turler || {}) }, sessizSaat: { ...VARSAYILAN.sessizSaat, ...(ayar.sessizSaat || {}) } };
  const d = fbRead(durumFile, { gonderilenler: [], onceki: {}, sonSorgu: {}, hata: { sayi: 0, sonraki: 0, mesaj: '' }, sonProgram: 0 });
  d.gonderilenler ||= []; d.onceki ||= {}; d.sonSorgu ||= {}; d.hata ||= { sayi: 0, sonraki: 0, mesaj: '' };
  const notifier = fbNotify();
  if (d.hata.sonraki && now < d.hata.sonraki) return null;
  try {
    let program = fbRead(programFile, null);
    if (!program || now - (d.sonProgram || 0) > 21600000) { program = await takimProgrami(436); fbWrite(programFile, program); d.sonProgram = now; }
    flow.set('fbProgram', program);
    let temel = fbRead(temelFile, {});
    const aktif = Object.keys(d.onceki).length > 0, temelVar = Object.keys(temel).length > 0;
    if (!aktif && d.temelBekle) d.sonTablo = 0;
    d.temelBekle = aktif;
    let tablo = temel;
    if (!temelVar || (!aktif && (!d.sonTablo || now - d.sonTablo >= 1800000))) {
      const ligler = [...new Set(program.map(m => m.lig).filter(Boolean))];
      const yeni = { ...temel }; let degisti = false;
      for (const lig of ligler) { try { yeni[lig] = await puanDurumu(lig); degisti = true; } catch (tabloHatasi) { node.warn('Puan durumu alinamadi (' + lig + '): ' + String(tabloHatasi.message || tabloHatasi)); } }
      if (degisti) { temel = yeni; tablo = yeni; fbWrite(temelFile, temel); flow.set('fbTablo', temel); d.sonTablo = now; }
    }
    const windows = maclariPenceresi(program, now), sent = new Set(d.gonderilenler);
    for (const mac of windows.hatirlatma) {
      const key = 'HATIRLATMA|' + mac.id;
      if (!sent.has(key)) { const e = { anahtar: key, tip: 'HATIRLATMA', dakika: '15', mac }; fbSend(e, izinli(ayar, e.tip, new Date(now + (180 + new Date(now).getTimezoneOffset()) * 60000)), notifier, ayar); sent.add(key); }
    }
    const watching = new Set(windows.takip.map(m => String(m.id)));
    for (const mac of windows.takip) {
      const id = String(mac.id); if (now - (d.sonSorgu[id] || 0) < 60000) continue;
      const live = await canliMac(mac.lig, id), diff = farkla(d.onceki[id] || null, live, sent);
      for (const key of diff.gonderilenler) sent.add(key);
      for (const e of diff.olaylar) {
        fbSend(e, izinli(ayar, e.tip, new Date(now + (180 + new Date(now).getTimezoneOffset()) * 60000)), notifier, ayar);
        if (e.tip === 'GOL_FB' && ayar.turler.golFb) flow.set('fbGol', { id: e.anahtar || ('gol|' + id + '|' + now), ts: now, skor: (Number(live.skorEv) || 0) + '-' + (Number(live.skorDep) || 0), ev: live.ev, dep: live.dep, oyuncu: e.oyuncu || '' });
        if (e.tip === 'MAC_BITTI' && !sent.has('SONUC_PUAN|' + id)) {
          const table = Object.keys(temel).length && temel[mac.lig] ? tahminiTablo(temel[mac.lig], live) : await puanDurumu(mac.lig), fb = table.find(p => String(p.takimId) === '436'), leader = table.find(p => Number(p.sira) === 1), next = program.find(m => m.durum === 'PLANLI' && Date.parse(m.tarih) > now) || null;
          if (fb && leader) { flow.set('fbPuan', { lig: mac.lig, fb, lider: leader }); const result = { anahtar: 'SONUC_PUAN|' + id, tip: 'SONUC_PUAN', mac: live, puan: fb, lider: leader, sonrakiMac: next }; fbSend(result, izinli(ayar, result.tip, new Date(now + (180 + new Date(now).getTimezoneOffset()) * 60000)), notifier, ayar); sent.add(result.anahtar); }
        }
      }
      d.onceki[id] = live; d.sonSorgu[id] = now;
    }
    for (const key of Object.keys(d.onceki)) if (!watching.has(key)) delete d.onceki[key];
    d.gonderilenler = [...diffSet(sent)].slice(-3000);
    if (d.hata.sayi >= 10 && ayar.telefon) notifier.telegramGonder('FENERBAHÇE CANLI: veri kaynağı geri geldi').catch(err => node.warn(String(err)));
    d.hata = { sayi: 0, sonraki: 0, mesaj: '' };
    const upcoming = program.filter(m => m.durum === 'PLANLI' && Date.parse(m.tarih) >= now), past = program.filter(m => Date.parse(m.tarih) < now);
    const ligAdlari = { 'tur.1': 'Süper Lig', 'uefa.europa': 'Avrupa Ligi', 'uefa.champions': 'Şampiyonlar Ligi', 'uefa.europa.conf': 'Konferans Ligi' };
    const gosterilen = { ...temel };
    for (const m of Object.values(d.onceki)) if (gosterilen[m.lig]) gosterilen[m.lig] = tahminiTablo(gosterilen[m.lig], m);
    tablo = gosterilen;
    flow.set('fbDurum', { program: { sonraki: upcoming.slice(0, 5), onceki: past.slice(-5) }, canli: Object.values(d.onceki).filter(m => ['CANLI','DEVRE'].includes(m.durum)), puan: flow.get('fbPuan') || null, tablo, ligAdlari, ayar, hata: d.hata, guncelleme: new Date().toISOString() });
    fbWrite(durumFile, d);
  } catch (e) {
    d.hata.sayi = (d.hata.sayi || 0) + 1; d.hata.mesaj = String(e.message || e).slice(0, 150); d.hata.sonraki = now + Math.min(300, 30 * 2 ** (d.hata.sayi - 1)) * 1000;
    if (d.hata.sayi === 10 && ayar.telefon) notifier.telegramGonder('FENERBAHÇE CANLI: veri kaynağına ulaşılamıyor').catch(err => node.warn(String(err)));
    fbWrite(durumFile, d);
  }
} catch (e) { node.warn(String(e)); }
finally { if (fbLockAcquired) flow.set('mesgul', 0); }
return null;
function diffSet(s) { return [...s]; }
`;
const motorFn = add('function', 'FB MOTOR', 520, 120, { libs: LIBS, outputs: 0, timeout: 0, wires: [], func: COMMON + motorCode });
add('inject', 'her dakika', 180, 120, { props: [{ p: 'payload' }], repeat: '60', crontab: '', once: true, onceDelay: 15, topic: '', wires: [[motorFn]] });

endpoint('get', '/fb', 200, `if (!fbLocal(msg)) return fbDeny(msg); msg.headers = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }; msg.payload = ${JSON.stringify(FB_HTML)}; return msg;`);
endpoint('get', '/fb/api/durum', 300, String.raw`if (!fbLocal(msg)) return fbDeny(msg); msg.headers = { 'content-type': 'application/json' }; msg.payload = flow.get('fbDurum') || { program: { sonraki: [], onceki: [] }, canli: [], puan: null, tablo: {}, ligAdlari: { 'tur.1': 'Süper Lig', 'uefa.europa': 'Avrupa Ligi', 'uefa.champions': 'Şampiyonlar Ligi', 'uefa.europa.conf': 'Konferans Ligi' }, ayar: fbRead(path.join(FB_DIR, 'ayar.json'), VARSAYILAN), hata: null, guncelleme: null }; return msg;`);
endpoint('post', '/fb/api/ayar', 360, String.raw`try { if (!fbLocal(msg)) return fbDeny(msg); const body = msg.payload || {}, file = path.join(FB_DIR, 'ayar.json'), current = fbRead(file, VARSAYILAN), next = { ...current }; if (typeof body.sesli === 'boolean') next.sesli = body.sesli; if (typeof body.telefon === 'boolean') next.telefon = body.telefon; if (['ust', 'alt', 'hepsi'].includes(body.anonsHedef)) next.anonsHedef = body.anonsHedef; if (body.turler && typeof body.turler === 'object') for (const k of Object.keys(VARSAYILAN.turler)) if (typeof body.turler[k] === 'boolean') next.turler[k] = body.turler[k]; if (body.sessizSaat && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(body.sessizSaat.bas || '') && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(body.sessizSaat.bit || '')) next.sessizSaat = body.sessizSaat; fbWrite(file, next); msg.payload = { ok: true, ayar: next }; } catch (e) { msg.statusCode = 400; msg.payload = { ok: false, hata: String(e.message || e) }; } return msg;`);
endpoint('get', '/fb/api/gol', 330, String.raw`if (!fbLocal(msg)) return fbDeny(msg); const g = flow.get('fbGol'); msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' }; const dd = flow.get('fbDurum') || {}, cm = (dd.canli || [])[0], mac = cm ? { ev: cm.ev, dep: cm.dep, skorEv: cm.skorEv, skorDep: cm.skorDep, dakika: cm.dakika, durum: cm.durum } : null; msg.payload = g ? { id: g.id, yas: Date.now() - g.ts, skor: g.skor, ev: g.ev, dep: g.dep, oyuncu: g.oyuncu, mac } : { id: null, mac }; return msg;`);
endpoint('get', '/fb/gol.js', 390, `msg.headers = { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' }; msg.payload = ${JSON.stringify(FB_GOLJS)}; return msg;`);
endpoint('post', '/fb/api/test', 480, String.raw`try { if (!fbLocal(msg)) return fbDeny(msg); const body = msg.payload || {}, ayar = fbRead(path.join(FB_DIR, 'ayar.json'), VARSAYILAN), n = fbNotify(); if (body.kanal === 'telegram') n.telegramGonder('FENERBAHÇE CANLI test mesaji').catch(e => node.warn(String(e))); else if (body.kanal === 'anons' && ayar.sesli) n.anonsGonder(String(body.metin || 'Fenerbahçe Canlı test mesajı').slice(0, 100), ayar.anonsHedef).catch(e => node.warn(String(e))); else if (body.kanal === 'gol') { flow.set('fbGol', { id: 'deneme|' + Date.now(), ts: Date.now(), skor: '1-0', ev: 'Fenerbahçe', dep: 'Trabzonspor', oyuncu: 'Deneme' }); } else { msg.statusCode = body.kanal === 'anons' ? 400 : 400; msg.payload = { ok: false, hata: body.kanal === 'anons' ? 'sesli kapali' : 'kanal gecersiz' }; return msg; } msg.payload = { ok: true }; } catch (e) { msg.statusCode = 500; msg.payload = { ok: false, hata: String(e.message || e) }; } return msg;`);
endpoint('post', '/fb/api/kurulum', 600, String.raw`try { if (!fbLocal(msg)) return fbDeny(msg); const body = msg.payload || {}, token = String(body.telegramToken || '').trim(), chat = String(body.telegramSohbet || '').trim(), dir = path.join(FB_DIR, 'gizli'); if (!token || !chat || /[\r\n]/.test(token + chat)) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'gecersiz kurulum' }; return msg; } fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); const tf = path.join(dir, 'telegram-token.txt'), cf = path.join(dir, 'telegram-chat-id.txt'); if (fs.existsSync(tf) || fs.existsSync(cf)) { msg.statusCode = 409; msg.payload = { ok: false, hata: 'kurulum zaten yapilmis' }; return msg; } fs.writeFileSync(tf, token, { mode: 0o600, flag: 'wx' }); fs.writeFileSync(cf, chat, { mode: 0o600, flag: 'wx' }); msg.payload = { ok: true }; } catch (e) { msg.statusCode = 500; msg.payload = { ok: false, hata: 'kurulum basarisiz' }; } return msg;`);
endpoint('post', '/fb/api/simule', 720, String.raw`try { if (!fbLocal(msg)) return fbDeny(msg); const n = Number(msg.payload?.adim); if (!Number.isInteger(n) || n < 0 || n > 9) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'adim 0-9 olmali' }; return msg; } const previous = n ? FB_STEPS[n - 1] : null, current = FB_STEPS[n], result = farkla(previous, current, new Set()); msg.payload = { ok: true, adim: n, olaylar: result.olaylar.map(e => ({ tip: e.tip, metin: metin.anonsMetni(e) })) }; } catch (e) { msg.statusCode = 500; msg.payload = { ok: false, hata: String(e.message || e) }; } return msg;`);

const flow = [{ id: TAB, type: 'tab', label: 'FENERBAHÇE CANLI', disabled: false, info: '' }, ...nodes];
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
for (const node of nodes.filter(n => n.type === 'function')) new AsyncFunction('msg', 'send', 'done', 'flow', 'global', 'context', 'node', node.func);
writeFileSync(join(ROOT, 'flow.json'), JSON.stringify(flow, null, 2), 'utf8');
console.log(`flow.json yazildi: ${nodes.length} dugum`);
