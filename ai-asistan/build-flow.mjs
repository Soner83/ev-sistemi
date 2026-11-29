// AI Asistan (Node-RED ayrı sekme): yazıyla ev kontrolü + akıllı sabah anonsu.
// Yapay zekâ: OpenAI uyumlu herhangi bir adres (FreeLLMAPI, Groq, Gemini...). Sırayla denenir, biri düşerse sonrakine geçer.
//   GET  /asistan              telefon sayfası (komut kutusu, sabah özeti, ayarlar)
//   POST /asistan/api/komut    {metin, kuru?, onay?}  → cihaz komutlarına çevirir, doğrular, uygular
//   POST /asistan/api/ozet     {hedef, kuru?}         → haber + hava + ev durumu → kısa Türkçe özet → hoparlör
//   GET  /asistan/api/ayar     ayarlar (anahtarlar gizli: yalnız son 4 hane)
//   POST /asistan/api/ayar     {saglayicilar?, sabah?}
// Kurallar (yapay zekâ ne derse desin sunucu uygular):
//   - sensörler ve "ISITMA MODU" değiştirilemez; adında alarm/kamera geçenler telefonda ayrıca onay ister
//   - yalnız mevcut /panel/api/* adresleri kullanılır (iHost'a doğrudan yazmaz)
//   - yalnız 192.168.1.x / iHost'tan istek kabul edilir
// Kullanım: node build-flow.mjs → flow.json · ilk kez POST /flow, sonra PUT /flow/<TAB> (başlık x-otomasyon-token)
// Geri alma: DELETE /flow/<TAB> (ayar dosyası /data/ai-asistan/ kalır, istenirse silinir)
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const TAB = existsSync(new URL('tab-id.txt', here)) ? readFileSync(new URL('tab-id.txt', here), 'utf8').trim() || 'aa00000000000000' : 'aa00000000000000';
const LIBS = [{ var: 'http', module: 'http' }, { var: 'https', module: 'https' }, { var: 'fs', module: 'fs' }];
const SAYFA = readFileSync(new URL('sayfa.html', here), 'utf8');

export const COMMON = String.raw`
const DIR = '/data/ai-asistan';
const AYAR = DIR + '/ayar.json';
const VARSAYILAN = {
  saglayicilar: [
    { ad: 'FreeLLMAPI', url: 'http://192.168.1.100:3001/v1', model: 'auto', anahtar: '', acik: false },
    { ad: 'Groq', url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', anahtar: '', acik: false },
    { ad: 'Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', anahtar: '', acik: false },
  ],
  sabah: { acik: false, saat: '08:00', hedef: 'hepsi' },
};
const yerelMi = (msg) => /^(127\.0\.0\.1|::1|192\.168\.1\.\d+)$/.test(String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '').replace(/^::ffff:/, ''));
function ayarOku() { try { const a = JSON.parse(fs.readFileSync(AYAR, 'utf8')); return { saglayicilar: a.saglayicilar || VARSAYILAN.saglayicilar, sabah: Object.assign({}, VARSAYILAN.sabah, a.sabah) }; } catch (e) { return JSON.parse(JSON.stringify(VARSAYILAN)); } }
function ayarYaz(a) { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(AYAR, JSON.stringify(a, null, 1), { mode: 0o600 }); }
function istek(url, secenek, govde, ms) {
  return new Promise((ok, red) => {
    const u = new URL(url); const lib = u.protocol === 'https:' ? https : http;
    const r = lib.request(u, secenek, (res) => { let b = ''; res.setEncoding('utf8'); res.on('data', (c) => b += c); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, body: b })); });
    r.setTimeout(ms || 15000, () => r.destroy(new Error('zaman aşımı')));
    r.on('error', red); if (govde != null) r.write(govde); r.end();
  });
}
async function yerel(method, yol, veri) {
  const g = veri == null ? null : JSON.stringify(veri);
  const r = await istek('http://127.0.0.1:1880' + yol, { method, headers: g ? { 'Content-Type': 'application/json' } : {} }, g, 60000);
  let j = null; try { j = JSON.parse(r.body); } catch (e) {}
  return { status: r.status, json: j };
}
// Yapay zekâ: açık sağlayıcılar sırayla; ilk cevap veren kazanır
async function llm(mesajlar, json) {
  const l = ayarOku().saglayicilar.filter((s) => s.acik && s.url && s.model);
  if (!l.length) throw new Error('yapay zekâ ayarlı değil (Ayarlar)');
  const hatalar = [];
  for (const s of l) {
    try {
      const govde = { model: s.model, messages: mesajlar, temperature: 0.2, max_tokens: 700 };
      if (json) govde.response_format = { type: 'json_object' };
      const h = { 'Content-Type': 'application/json' }; if (s.anahtar) h.Authorization = 'Bearer ' + s.anahtar;
      let r = await istek(s.url.replace(/\/+$/, '') + '/chat/completions', { method: 'POST', headers: h }, JSON.stringify(govde), 25000);
      if (r.status === 400 && json) { delete govde.response_format; r = await istek(s.url.replace(/\/+$/, '') + '/chat/completions', { method: 'POST', headers: h }, JSON.stringify(govde), 25000); }
      if (r.status !== 200) throw new Error('HTTP ' + r.status);
      const t = JSON.parse(r.body).choices[0].message.content;
      if (!t) throw new Error('boş cevap');
      return { metin: String(t), saglayici: s.ad };
    } catch (e) { hatalar.push(s.ad + ': ' + String(e.message || e).slice(0, 60)); }
  }
  throw new Error('yapay zekâ cevap vermedi (' + hatalar.join(' · ') + ')');
}
function jsonAyikla(t) {
  t = String(t).replace(/^\s*\x60\x60\x60(?:json)?/i, '').replace(/\x60\x60\x60\s*$/, '');
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b < a) throw new Error('yapay zekâ anlaşılır cevap vermedi');
  return JSON.parse(t.slice(a, b + 1));
}
// ---- cihaz listesi → kontrol edilebilir öğeler ----
const SENSOR = /sensor|contact|motion|temperature|humidity|illumination|button|water|smoke/i;
function ogeler(liste) {
  const o = [];
  for (const d of liste || []) {
    const yet = new Set((d.capabilities || []).map((c) => c.capability));
    const st = d.state || {};
    const ad = String(d.name || '').trim();
    const salt = SENSOR.test(d.display_category || '') || /ISITMA MODU/i.test(ad) || !(yet.has('power') || yet.has('toggle') || yet.has('motor-control'));
    const onay = /alarm|kamera/i.test(ad);
    const kanallar = st.toggle && typeof st.toggle === 'object' ? Object.keys(st.toggle) : [];
    if (yet.has('toggle') && kanallar.length > 1) {
      for (const k of kanallar) {
        const kad = (d.toggle_names && d.toggle_names[k]) || (ad + ' ' + k);
        o.push({ sn: d.serial_number, kanal: k, ad: String(kad).trim(), tur: 'anahtar', acik: st.toggle[k] && st.toggle[k].toggleState === 'on', online: d.online, salt, onay: onay || /alarm|kamera/i.test(kad) });
      }
      continue;
    }
    const tur = yet.has('motor-control') ? 'perde' : yet.has('brightness') ? 'lamba' : (d.display_category || 'cihaz');
    const acik = st.power ? st.power.powerState === 'on' : (st.toggle && Object.values(st.toggle)[0] ? Object.values(st.toggle)[0].toggleState === 'on' : null);
    const e = { sn: d.serial_number, ad, tur, acik, online: d.online, salt, onay, yet: [...yet] };
    if (!yet.has('power') && yet.has('toggle') && kanallar.length === 1) e.kanal = kanallar[0];
    if (st.brightness) e.parlaklik = st.brightness.brightness;
    if (st.percentage) e.kapalilik = st.percentage.percentage;
    if (st.contact) e.pencereAcik = st.contact.contact === true;
    if (st.temperature) e.derece = st.temperature.temperature;
    o.push(e);
  }
  return o;
}
async function cihazlar() {
  const r = await yerel('GET', '/panel/api/devices');
  const l = r.json && r.json.data && r.json.data.device_list;
  if (!Array.isArray(l)) throw new Error('cihaz listesi alınamadı');
  return ogeler(l);
}
// İşlem → iHost durum komutu (izin listesi Ev Paneli'ndekiyle aynı)
function komutYap(c, islem, deger) {
  const yet = new Set(c.yet || []);
  if (islem === 'ac' || islem === 'kapat') {
    const v = islem === 'ac' ? 'on' : 'off';
    if (c.kanal) return { toggle: { [c.kanal]: { toggleState: v } } };
    if (c.tur === 'perde') return { 'motor-control': { motorControl: islem === 'ac' ? 'open' : 'close' } };
    if (yet.has('power')) return { power: { powerState: v } };
    return null;
  }
  if (islem === 'parlaklik' && yet.has('brightness')) {
    const p = Math.round(Number(deger)); if (!Number.isFinite(p) || p < 1 || p > 100) return null;
    return { power: { powerState: 'on' }, brightness: { brightness: p } };
  }
  if (islem === 'perde_dur' && c.tur === 'perde') return { 'motor-control': { motorControl: 'stop' } };
  return null;
}
`;

const SISTEM = `Sen bir evin akıllı ev asistanısın. Kullanıcı Türkçe bir komut yazar. Sana evdeki cihazların listesi verilir (n = numara).
SADECE şu biçimde JSON döndür, başka hiçbir şey yazma:
{"islemler":[{"n":3,"islem":"ac"}],"kombi":null,"cevap":"Mutfak ışığı açılıyor."}
islem değerleri: "ac", "kapat", "parlaklik" (deger: 1-100), "perde_dur". Perdeyi açmak "ac", kapatmak "kapat".
"kombi": kullanıcı kombi/ısıtma derecesi isterse sayı (5-32), yoksa null.
"salt":true olan cihazlara (sensör, ısıtma modu) işlem yazma; soru soruluyorsa listeden bakıp "cevap"ta yanıtla ("Hangi pencereler açık?" gibi).
Emin olmadığın cihazı seçme; anlamadıysan islemler boş kalsın ve "cevap"ta kısaca sor.
"cevap" kısa, sade Türkçe tek cümle olsun.`;

let i = 0; const id = () => 'aa' + TAB.slice(2, 6) + String(++i).padStart(10, '0');
const nodes = [];
const add = (o) => { o.id ??= id(); o.z = TAB; nodes.push(o); return o.id; };
const jsonRes = (y) => add({ type: 'http response', name: 'json', statusCode: '', headers: { 'cache-control': 'no-store' }, x: 680, y, wires: [] });
const IZIN = `if (!yerelMi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'izin yok' }; return msg; }\n`;

// 1) Komut
{
  const res = jsonRes(60);
  const fn = add({ type: 'function', name: 'komutu uygula', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 60, wires: [[res]], func: COMMON + `const SISTEM = ${JSON.stringify(SISTEM)};\n` + IZIN + String.raw`
const b = msg.payload || {};
try {
  // Onaylı bekleyen komut: telefon "Evet" deyince
  if (b.onay) {
    const bek = flow.get('bekleyen');
    if (!bek || bek.token !== b.onay || Date.now() - bek.zaman > 60000) { msg.statusCode = 410; msg.payload = { ok: false, hata: 'onay süresi doldu, komutu yeniden yaz' }; return msg; }
    flow.set('bekleyen', null);
    msg.payload = await uygula(bek.plan, bek.cevap, bek.saglayici); return msg;
  }
  const metin = String(b.metin || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!metin) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'komut boş' }; return msg; }
  const l = await cihazlar();
  const liste = l.map((c, n) => Object.assign({ n }, { ad: c.ad, tur: c.tur, acik: c.acik, cevrimici: c.online }, c.salt ? { salt: true } : {},
    c.parlaklik != null ? { parlaklik: c.parlaklik } : {}, c.pencereAcik != null ? { pencereAcik: c.pencereAcik } : {}, c.derece != null ? { derece: c.derece } : {}));
  let kombi = null; try { const t = await yerel('GET', '/panel/api/termostat'); kombi = t.json; } catch (e) {}
  const ai = await llm([{ role: 'system', content: SISTEM },
    { role: 'user', content: 'Cihazlar: ' + JSON.stringify(liste) + (kombi ? '\nKombi: ' + JSON.stringify({ oda: kombi.sicaklik || kombi.oda, hedef: kombi.hedef }) : '') + '\nKomut: ' + metin }], true);
  const j = jsonAyikla(ai.metin);
  const plan = []; const atlanan = [];
  for (const x of Array.isArray(j.islemler) ? j.islemler.slice(0, 15) : []) {
    const c = l[Number(x.n)];
    if (!c) { atlanan.push('bilinmeyen cihaz'); continue; }
    if (c.salt) { atlanan.push(c.ad + ' (değiştirilemez)'); continue; }
    const state = komutYap(c, String(x.islem), x.deger);
    if (!state) { atlanan.push(c.ad + ' (' + x.islem + ' desteklenmiyor)'); continue; }
    plan.push({ sn: c.sn, ad: c.ad, islem: String(x.islem), deger: x.deger, state, onay: c.onay });
  }
  let hedef = null;
  if (j.kombi != null) { const v = Number(j.kombi); if (Number.isFinite(v) && v >= 5 && v <= 32) hedef = Math.round(v * 10) / 10; else atlanan.push('kombi derecesi 5-32 olmalı'); }
  const tam = { cihaz: plan, kombi: hedef, atlanan };
  const cevap = String(j.cevap || '').slice(0, 200);
  if (b.kuru) { msg.payload = { ok: true, kuru: true, cevap, plan: tam, saglayici: ai.saglayici }; return msg; }
  if (plan.some((p) => p.onay)) {
    const token = Math.random().toString(36).slice(2, 10);
    flow.set('bekleyen', { token, plan: tam, cevap, saglayici: ai.saglayici, zaman: Date.now() });
    msg.payload = { ok: true, onayGerekli: true, token, cevap, soru: 'Emin misin? ' + plan.filter((p) => p.onay).map((p) => p.ad + ' → ' + p.islem).join(', '), plan: tam };
    return msg;
  }
  msg.payload = await uygula(tam, cevap, ai.saglayici);
} catch (e) { msg.statusCode = 502; msg.payload = { ok: false, hata: String(e.message || e).slice(0, 200) }; }
return msg;

async function uygula(tam, cevap, saglayici) {
  const yapilan = [];
  for (const p of tam.cihaz) {
    try { const r = await yerel('PUT', '/panel/api/devices/' + encodeURIComponent(p.sn), { state: p.state }); yapilan.push({ ad: p.ad, islem: p.islem, ok: !!(r.json && r.json.error === 0) }); }
    catch (e) { yapilan.push({ ad: p.ad, islem: p.islem, ok: false }); }
  }
  if (tam.kombi != null) { try { const r = await yerel('POST', '/panel/api/termostat/hedef', { hedef: tam.kombi }); yapilan.push({ ad: 'Kombi', islem: tam.kombi + '°', ok: r.status === 200 && !(r.json && r.json.ok === false) }); } catch (e) { yapilan.push({ ad: 'Kombi', islem: tam.kombi + '°', ok: false }); } }
  const g = flow.get('gunluk') || []; g.unshift({ zaman: new Date().toISOString(), cevap, yapilan, saglayici }); flow.set('gunluk', g.slice(0, 30));
  node.status({ fill: yapilan.every((y) => y.ok) ? 'green' : 'yellow', shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + ' ' + yapilan.length + ' işlem' });
  return { ok: yapilan.every((y) => y.ok), cevap, yapilan, atlanan: tam.atlanan, saglayici };
}` });
  add({ type: 'http in', name: 'POST /asistan/api/komut', url: '/asistan/api/komut', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 60, wires: [[fn]] });
}

// 2) Sabah özeti (elle + her dakika saat kontrolü)
const OZET = String.raw`
async function ozet(hedef, kuru) {
  const [h, l, t] = await Promise.all([
    yerel('POST', '/anons/api/haber', { hedef, kuru: true }).then((r) => (r.json && r.json.metin) || []).catch(() => []),
    cihazlar().catch(() => []),
    yerel('GET', '/panel/api/termostat').then((r) => r.json).catch(() => null)]);
  const ev = {
    acikPencereler: l.filter((c) => c.pencereAcik).map((c) => c.ad),
    acikIsiklar: l.filter((c) => !c.salt && c.acik && /lamba|light|anahtar|switch|ışık|led/i.test(c.tur + ' ' + c.ad)).map((c) => c.ad),
    cevrimdisi: l.filter((c) => c.online === false).map((c) => c.ad).slice(0, 5),
    kombi: t ? { oda: t.sicaklik || t.oda, hedef: t.hedef, yaniyor: t.yaniyor } : null };
  const ai = await llm([{ role: 'system', content: 'Evin sabah anonsunu yazıyorsun. Hoparlörden Türkçe okunacak. 5-7 kısa cümle yaz, her cümle 160 harften kısa olsun. Sıra: selam + tarih/saat, hava, evle ilgili önemli 1-2 not (açık pencere, açık ışık, kombi; önemli değilse atla), sonra en önemli 3 haber kısaca. Emoji, madde işareti, başlık kullanma. Sadece cümleleri yaz.' },
    { role: 'user', content: 'Tarih/hava ve haberler: ' + JSON.stringify(h) + '\nEv: ' + JSON.stringify(ev) }], false);
  const cumleler = ai.metin.replace(/[*#•]/g, ' ').split(/(?<=[.!?])\s+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length > 1).map((s) => s.slice(0, 178)).slice(0, 8);
  if (!cumleler.length) throw new Error('özet boş');
  if (kuru) return { ok: true, kuru: true, cumleler, saglayici: ai.saglayici };
  const sonuc = [];
  for (const c of cumleler) { const r = await yerel('POST', '/anons/api/gonder', { metin: c, hedef }).catch((e) => ({ json: { ok: false, hata: e.message } })); sonuc.push(!!(r.json && r.json.ok)); }
  node.status({ fill: sonuc.every(Boolean) ? 'green' : 'yellow', shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + ' özet ' + cumleler.length + ' cümle' });
  return { ok: sonuc.some(Boolean), cumleler, saglayici: ai.saglayici };
}
`;
{
  const res = jsonRes(140);
  const fn = add({ type: 'function', name: 'sabah özeti', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 140, wires: [[res]], func: COMMON + OZET + IZIN + String.raw`
const b = msg.payload || {};
const hedef = ['ust', 'alt'].includes(b.hedef) ? b.hedef : 'hepsi';
try { msg.payload = await ozet(hedef, !!b.kuru); } catch (e) { msg.statusCode = 502; msg.payload = { ok: false, hata: String(e.message || e).slice(0, 200) }; }
return msg;` });
  add({ type: 'http in', name: 'POST /asistan/api/ozet', url: '/asistan/api/ozet', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 140, wires: [[fn]] });
  const zfn = add({ type: 'function', name: 'saat geldi mi?', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 190, wires: [[]], func: COMMON + OZET + String.raw`
const s = ayarOku().sabah;
if (!s.acik) return null;
const simdi = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Istanbul' }));
const hhmm = String(simdi.getHours()).padStart(2, '0') + ':' + String(simdi.getMinutes()).padStart(2, '0');
const gun = simdi.toDateString();
if (hhmm !== s.saat || flow.get('sonSabah') === gun) return null;
flow.set('sonSabah', gun);
try { await ozet(s.hedef || 'hepsi', false); } catch (e) { node.status({ fill: 'red', shape: 'dot', text: String(e.message || e).slice(0, 40) }); }
return null;` });
  add({ type: 'inject', name: 'her dakika', props: [], repeat: '60', crontab: '', once: false, onceDelay: '', topic: '', x: 160, y: 190, wires: [[zfn]] });
}

// 3) Ayarlar
{
  const res = jsonRes(260);
  const fn = add({ type: 'function', name: 'ayar', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 260, wires: [[res]], func: COMMON + IZIN + String.raw`
const a = ayarOku();
if (msg.req.method === 'POST') {
  const b = msg.payload || {};
  if (Array.isArray(b.saglayicilar)) {
    a.saglayicilar = b.saglayicilar.slice(0, 6).map((s, i) => {
      const eski = a.saglayicilar[i] || {};
      const url = String(s.url || '').trim();
      if (url && !/^https?:\/\/[^\s]+$/.test(url)) throw new Error('adres hatalı: ' + url);
      return { ad: String(s.ad || 'Sağlayıcı').slice(0, 30), url, model: String(s.model || '').trim().slice(0, 80), acik: !!s.acik,
        anahtar: s.anahtar === undefined || s.anahtar === '••••' ? (eski.anahtar || '') : String(s.anahtar).trim().slice(0, 300) };
    });
  }
  if (b.sabah) a.sabah = { acik: !!b.sabah.acik, saat: /^\d\d:\d\d$/.test(b.sabah.saat) ? b.sabah.saat : '08:00', hedef: ['ust', 'alt'].includes(b.sabah.hedef) ? b.sabah.hedef : 'hepsi' };
  ayarYaz(a);
}
if (msg.req.query && msg.req.query.dene) {
  try { const r = await llm([{ role: 'user', content: 'Sadece "tamam" yaz.' }], false); msg.payload = { ok: true, saglayici: r.saglayici, cevap: r.metin.slice(0, 40) }; }
  catch (e) { msg.payload = { ok: false, hata: String(e.message || e).slice(0, 300) }; }
  return msg;
}
msg.payload = { saglayicilar: a.saglayicilar.map((s) => Object.assign({}, s, { anahtar: s.anahtar ? '••••' : '', anahtarSon: s.anahtar ? s.anahtar.slice(-4) : '' })), sabah: a.sabah, gunluk: (flow.get('gunluk') || []).slice(0, 10) };
return msg;` });
  add({ type: 'http in', name: 'GET /asistan/api/ayar', url: '/asistan/api/ayar', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 240, wires: [[fn]] });
  add({ type: 'http in', name: 'POST /asistan/api/ayar', url: '/asistan/api/ayar', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 280, wires: [[fn]] });
}

// 4) Telefon sayfası
{
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 680, y: 340, wires: [] });
  const fn = add({ type: 'function', name: 'sayfa', outputs: 1, x: 400, y: 340, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(SAYFA) + '; return msg;' });
  add({ type: 'http in', name: 'GET /asistan', url: '/asistan', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 340, wires: [[fn]] });
}

const flow = { id: TAB, label: 'AI Asistan', info: 'Yazıyla ev kontrolü + akıllı sabah anonsu. Kaynak: ai-asistan\\\\', nodes };
if (TAB === 'aa00000000000000') { delete flow.id; flow.nodes.forEach((x) => { delete x.z; }); }
writeFileSync(new URL('flow.json', here), JSON.stringify(flow, null, 1));
console.log('flow.json yazıldı:', nodes.length, 'düğüm, sekme', TAB);
