// Cast Tema sekmesi: iHost Cast duvar kağıdı + bizim kartlar için ortak stil.
//   GET /tema/arkaplan.svg  (Cast setting.background_color = bu adres)
//   GET /tema/kart.css      (Saat, Hava, Kombi, Süpürge, Harita, 3D, Kapı kartları)
// Kullanım: node build-flow.mjs → flow.json · güncelleme PUT /flow/c99d7ff5f7c5a8d3
// Başlık: x-otomasyon-token · Geri alma: DELETE /flow/c99d7ff5f7c5a8d3 + Cast arka planını eski renge (#193E59) döndür
import fs from 'node:fs';
const oku = f => fs.readFileSync(new URL('./' + f, import.meta.url), 'utf8');
const Z = 'c99d7ff5f7c5a8d3';
const n = (id, o) => ({ id: 'ct' + id, z: Z, ...o });
const dosya = (k, url, ad, tur, y) => [
  n(k + 'in', { type: 'http in', name: 'GET ' + url, url, method: 'get', x: 150, y, wires: [['ct' + k + 'tp']] }),
  n(k + 'tp', { type: 'template', name: ad, field: 'payload', fieldType: 'msg', format: 'text', syntax: 'plain', template: oku(ad), output: 'str', x: 350, y, wires: [['ct' + k + 'hd']] }),
  n(k + 'hd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: JSON.stringify({ 'content-type': tur, 'cache-control': 'no-cache', 'access-control-allow-origin': '*' }), tot: 'json' }], x: 530, y, wires: [['ctout']] }),
];
// iHost Cast UI kartları (Mushroom tarzı): açılışta bir kez; aynı adresli kart varsa yenisini açmaz.
const KARTLAR = [['isik', 'IŞIKLAR'], ['led', 'LED VE PRİZLER'], ['perde', 'PERDELER'], ['guvenlik', 'GÜVENLİK'], ['alarm', 'ALARM KUR'], ['kombi', 'KOMBİ YANIYOR'], ['bilgi', 'DURUM'], ['sahne', 'SENARYOLAR'],
  ['mod', 'GÜVENLİK MODLARI'], ['gunluk', 'SAHNE GÜNLÜĞÜ'], ['lamba', 'LAMBADERLER'], ['tablet', 'TABLET İNTERNETİ']];
// Gizli 2. pano (cid 3, '⚙ SİSTEM (dokunmayın)': senaryo 1,3,2,7,4 ve güvenlik 1-3 bu panoda kayıtlı) şifresiz anahtarıyla (cast/3/access_token) iHost'a istek. Anahtar 10 dk saklanır.
const CAST = String.raw`
const cast = (yol, method, govde) => new Promise((ok, red) => {
  const s = govde ? JSON.stringify(govde) : null;
  const r = http.request({ hostname: '192.168.1.112', port: 80, path: '/api/v1/rest/cast/3' + yol, method: method || 'GET', timeout: 10000,
    headers: Object.assign({}, msg && msg.__tok ? { Authorization: 'Bearer ' + msg.__tok } : {}, s ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(s) } : {}) },
    res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ error: -1, ham: b.slice(0, 80) }); } }); });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); if (s) r.write(s); r.end();
});
const anahtar = async (yenile) => {
  const k = flow.get('castTok');
  if (!yenile && k && Date.now() - k.t < 600000) return k.tok;
  msg.__tok = null; const a = await cast('/access_token?pin_code=');
  const tok = a && a.data && a.data.cast_at; if (!tok) throw new Error('anahtar yok');
  flow.set('castTok', { tok, t: Date.now() }); return tok;
};
const castYetkili = async (yol, method, govde) => {
  msg.__tok = await anahtar(); let r = await cast(yol, method, govde);
  if (r && r.error === 401) { msg.__tok = await anahtar(true); r = await cast(yol, method, govde); }
  return r;
};
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
`;
// Senaryo çalıştır: POST /tema/api/sahne/:sid → GET cast/1/scene/<sid>/exec (yalnız panodaki manuel senaryolar)
const sahneFn = CAST + String.raw`
const IZIN = [1, 2, 3, 4, 7];
const kaydet = (p) => { const l = flow.get('sahneGunluk') || []; l.unshift(Object.assign({ zaman: new Date().toISOString(), ip: String(msg.req.ip || ''), sid: msg.req.params.sid }, p)); flow.set('sahneGunluk', l.slice(0, 10)); };
const kuru = msg.req.query && msg.req.query.kuru === '1'; // deneme: olmayan senaryo 999 → beklenen error 180006
const sid = kuru ? 999 : Number(msg.req.params.sid);
if (!kuru && !IZIN.includes(sid)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'izin yok' }; kaydet(msg.payload); return msg; }
try { const s = await castYetkili('/scene/' + sid + '/exec'); msg.statusCode = 200; msg.payload = { ok: s.error === 0, error: s.error, kuru }; }
catch (e) { msg.statusCode = 502; msg.payload = { ok: false, hata: e.message }; }
kaydet(msg.payload);
return msg;`;
// Güvenlik modları: GET /tema/api/guvenlik, POST /tema/api/guvenlik/:sid {acik}
const modOkuFn = CAST + String.raw`
try { const s = await castYetkili('/security'); const d = s.data || {};
  msg.payload = { ok: s.error === 0, alarm: d.alarm_state, modlar: (d.securities || []).map(x => ({ sid: x.sid, ad: String(x.name || '').trim(), acik: !!x.enable })) };
} catch (e) { msg.statusCode = 502; msg.payload = { ok: false, hata: e.message }; }
return msg;`;
const modYazFn = CAST + String.raw`
const sid = Number(msg.req.params.sid); const acik = !!(msg.payload && msg.payload.acik);
if (![1, 2, 3].includes(sid)) { msg.statusCode = 403; msg.payload = { ok: false }; return msg; }
try { const s = await castYetkili('/security/' + sid, 'PUT', { enable: acik }); msg.payload = { ok: s.error === 0, error: s.error }; }
catch (e) { msg.statusCode = 502; msg.payload = { ok: false, hata: e.message }; }
return msg;`;
// Sahne günlüğü (iHost) + tablet şarj olayları + tablet interneti otomasyonu (açıldı/kapandı): GET /tema/api/sahne-log
const logFn = CAST + String.raw`
let sarj = []; try { sarj = JSON.parse(fs.readFileSync('/data/tema/sarj.json', 'utf8')).olaylar || []; } catch (e) {}
let sis = []; try { sis = JSON.parse(fs.readFileSync('/data/tema/sistem.json', 'utf8')).olaylar || []; } catch (e) {}
let net = []; try { net = JSON.parse(fs.readFileSync('/data/tema/internet.json', 'utf8')).olaylar || []; } catch (e) {}
let uyr = []; try { uyr = JSON.parse(fs.readFileSync('/data/tema/uyari.json', 'utf8')).olaylar || []; } catch (e) {} // Bağlantı İzleme uyarıları
const SISAD = { ihost: 'iHost yeniden başladı', modem: 'Modem yeniden başladı' };
try { const s = await castYetkili('/scene/snapshots?num=20'); const l = (s.data && s.data.logs) || [];
  const logs = l.map(x => ({ ad: String(x.scene_name || '').trim(), zaman: x.opt_time, ok: x.exec_result === 1, tip: x.scene_type }))
    .concat(sarj.map(x => ({ ad: x.basladi ? 'Tablet şarjı başladı' : 'Tablet şarjı bitti', zaman: x.zaman, ok: true, tip: 'sarj', basladi: x.basladi })))
    .concat(sis.map(x => ({ ad: SISAD[x.tip] || x.tip, zaman: x.zaman, ok: true, tip: 'sistem', sure: x.sure })))
    .concat(net.map(x => ({ ad: 'Tablet interneti ' + (x.acik ? 'açıldı' : 'kapandı'), zaman: x.zaman, ok: x.ok !== false, tip: 'internet', acik: x.acik })))
    .concat(uyr.map(x => ({ ad: x.ad, zaman: x.zaman, ok: true, tip: 'uyari', duzeldi: !!x.duzeldi })))
    .sort((a, b) => b.zaman - a.zaman).slice(0, 20);
  msg.payload = { ok: s.error === 0, logs };
} catch (e) { msg.statusCode = 502; msg.payload = { ok: false, hata: e.message }; }
return msg;`;
// Tablet şarjı (TABLET ŞARJI prizi) açılınca/kapanınca olay kaydı: 20 sn'de bir okunur, /data/tema/sarj.json (son 30 olay)
const sarjIzle = String.raw`
const SN = 'c81846e6-7266-479c-9230-a3dd71280e02', DOSYA = '/data/tema/sarj.json';
const al = () => new Promise((ok, red) => { http.get({ hostname: '127.0.0.1', port: 1880, path: '/panel/api/devices', timeout: 15000 }, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { red(e); } }); }).on('error', red); });
const j = await al(); const l = (j.data && (j.data.device_list || j.data)) || [];
const d = l.find(x => x.serial_number === SN); if (!d || !d.state || !d.state.power) return null;
const acik = d.state.power.powerState === 'on';
let k = { son: null, olaylar: [] }; try { k = JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch (e) {}
if (k.son === acik) return null;
k.olaylar = k.olaylar || []; if (!k.olaylar.length || k.son !== null) k.olaylar.unshift({ basladi: acik, zaman: d.state.power.updated_at || Date.now() });
k.son = acik; k.olaylar = (k.olaylar || []).slice(0, 30);
fs.mkdirSync('/data/tema', { recursive: true }); fs.writeFileSync(DOSYA, JSON.stringify(k));
return null;`;
// iHost ve modem yeniden başlama kaydı: 30 sn'de bir iHost arayüzüne (127.0.0.1:80) ve modeme (192.168.1.1:80) bakar.
// Art arda 2+ kez (≥1 dk) cevap yoksa ve sonra gelirse "yeniden başladı" olayı yazar (zaman = ilk cevapsızlık).
// Node-RED açılırken cihaz (iHost) çalışma süresi 15 dk'dan azsa iHost tamamen yeniden başlamış demektir.
// Kayıt /data/tema/sistem.json (son 30 olay).
const sistemIzle = String.raw`
const DOSYA = '/data/tema/sistem.json';
const dene = (host) => new Promise(ok => { const q = http.get({ host, port: 80, path: '/', timeout: 6000 }, r => { r.resume(); ok(true); }); q.on('timeout', () => { q.destroy(); ok(false); }); q.on('error', () => ok(false)); });
let k = { olaylar: [] }; try { k = JSON.parse(fs.readFileSync(DOSYA, 'utf8')); } catch (e) {}
k.olaylar = k.olaylar || [];
let degisti = false;
const ekle = (tip, zaman, sure) => { if (k.olaylar.some(o => o.tip === tip && Math.abs(o.zaman - zaman) < 10 * 60000)) return; k.olaylar.unshift({ tip, zaman, sure }); degisti = true; };
if (!context.get('basladi')) { context.set('basladi', true); const up = os.uptime(); if (up < 900) ekle('ihost', Date.now() - up * 1000, null); }
const st = context.get('st') || {};
for (const [tip, host] of [['ihost', '127.0.0.1'], ['modem', '192.168.1.1']]) {
  const s = st[tip] || (st[tip] = { hata: 0, ilk: null });
  if (!(await dene(host))) { s.hata++; if (!s.ilk) s.ilk = Date.now(); }
  else { if (s.hata >= 2) ekle(tip, s.ilk, Date.now() - s.ilk); s.hata = 0; s.ilk = null; }
}
context.set('st', st);
node.status({ fill: 'green', shape: 'dot', text: 'iHost ' + (st.ihost.hata ? 'yok' : 'tamam') + ' · modem ' + (st.modem.hata ? 'yok' : 'tamam') });
if (degisti) { k.olaylar = k.olaylar.slice(0, 30); fs.mkdirSync('/data/tema', { recursive: true }); fs.writeFileSync(DOSYA, JSON.stringify(k)); }
return null;`;
// Ölçüm geçmişi: 10 dk'da bir Ev Paneli API'sinden oku, son 24 saati (144 nokta) sakla.
const gecmisTopla = String.raw`
const al = () => new Promise((ok, red) => { http.get({ hostname: '127.0.0.1', port: 1880, path: '/panel/api/devices', timeout: 15000 }, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { red(e); } }); }).on('error', red); });
const j = await al(); const l = (j.data && (j.data.device_list || j.data)) || [];
const bul = sn => (l.find(d => d.serial_number === sn) || {}).state || {};
const oda = bul('853304f3-2ee2-4047-881d-40ee10f7168a'), hub = bul('d5ff1075-829b-4daf-8e31-df82548a2cb7'), led = bul('0xa4c138086eefffff');
const g = flow.get('gecmis') || []; g.push({ t: Date.now(), sic: oda.temperature && oda.temperature.temperature, nem: oda.humidity && oda.humidity.humidity,
  lux: hub.illumination && hub.illumination.illumination, w: led['electric-power'] && led['electric-power']['electric-power'] });
flow.set('gecmis', g.slice(-144));
return null;`;
const gecmisOku = String.raw`msg.headers = {'content-type':'application/json','cache-control':'no-store'};
msg.payload = flow.get('gecmis') || [];
return msg;`;
const kartFn = String.raw`
const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
const cagir = (method, govde) => new Promise((ok, red) => {
  const s = govde ? JSON.stringify(govde) : null;
  const r = http.request({ hostname: '192.168.1.112', port: 80, path: '/open-api/v1/rest/ui/cards', method, timeout: 15000,
    headers: Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, s ? { 'Content-Length': Buffer.byteLength(s) } : {}) }, res => {
    let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ ham: b.slice(0, 200) }); } });
  });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı')));
  if (s) r.write(s); r.end();
});
const liste = await cagir('GET');
const kartlar = (liste && liste.data && (liste.data.card_list || liste.data.cards || liste.data)) || [];
const sonuc = {};
for (const [g, ad] of ${JSON.stringify(KARTLAR)}) {
  const SRC = 'http://192.168.1.112:1880/tema/mantar?g=' + g;
  const k = (Array.isArray(kartlar) ? kartlar : []).find(x => JSON.stringify(x).includes('/tema/mantar?g=' + g + '"'));
  if (k) { sonuc[g] = { durum: 'zaten var', id: k.id || k.card_id }; continue; }
  const r = await cagir('POST', { label: ad,
    web_settings: { default: '2×1', dimensions: [{ size: '2×1', src: SRC }, { size: '1×1', src: SRC }], drawer_component: { src: SRC } },
    cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src: SRC }] } });
  sonuc[g] = { durum: r && r.error === 0 ? 'oluşturuldu' : 'hata', id: r && r.data && (r.data.id || r.data.card_id), yanit: JSON.stringify(r).slice(0, 200) };
}
flow.set('kartlar', sonuc);
return null;`;
const flow = {
  id: Z, label: 'Cast Tema', info: 'iHost Cast duvar kağıdı ve kart stili. Kaynak: cast-tema\\\\',
  nodes: [
    ...dosya('a', '/tema/arkaplan.svg', 'arkaplan.svg', 'image/svg+xml', 60),
    ...dosya('c', '/tema/kart.css', 'kart.css', 'text/css; charset=utf-8', 140),
    n('min', { type: 'http in', name: 'GET /tema/mantar', url: '/tema/mantar', method: 'get', x: 150, y: 220, wires: [['ctmtp']] }),
    n('mtp', { type: 'template', name: 'mantar.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: oku('mantar.html'), output: 'str', x: 350, y: 220, wires: [['ctmhd']] }),
    n('mhd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 530, y: 220, wires: [['ctout']] }),
    n('kin', { type: 'inject', name: 'bir kez', props: [], repeat: '', crontab: '', once: true, onceDelay: '5', topic: '', x: 150, y: 300, wires: [['ctkfn']] }),
    n('kfn', { type: 'function', name: 'Cast kartlarını oluştur', func: kartFn, outputs: 0, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }], x: 380, y: 300, wires: [] }),
    n('kgi', { type: 'http in', name: 'GET /tema/api/kartlar', url: '/tema/api/kartlar', method: 'get', x: 160, y: 340, wires: [['ctkgf']] }),
    n('kgf', { type: 'function', name: 'kart durumu', outputs: 1, x: 380, y: 340, func: `msg.headers = {'content-type':'application/json','cache-control':'no-store'};\nmsg.payload = flow.get('kartlar') || { durum: 'bekliyor' };\nreturn msg;`, wires: [['ctout']] }),
    n('sin', { type: 'http in', name: 'POST /tema/api/sahne/:sid', url: '/tema/api/sahne/:sid', method: 'post', x: 170, y: 400, wires: [['ctsfn']] }),
    n('sfn', { type: 'function', name: 'senaryo çalıştır', func: sahneFn, outputs: 1, libs: [{ var: 'http', module: 'http' }], x: 400, y: 400, wires: [['ctout']] }),
    n('sgi', { type: 'http in', name: 'GET /tema/api/sahne-gunluk', url: '/tema/api/sahne-gunluk', method: 'get', x: 170, y: 440, wires: [['ctsgf']] }),
    n('sgf', { type: 'function', name: 'senaryo günlüğü', outputs: 1, x: 400, y: 440, func: `msg.headers = {'content-type':'application/json','cache-control':'no-store'};\nmsg.payload = flow.get('sahneGunluk') || [];\nreturn msg;`, wires: [['ctout']] }),
    n('gmi', { type: 'http in', name: 'GET /tema/api/guvenlik', url: '/tema/api/guvenlik', method: 'get', x: 170, y: 500, wires: [['ctgmf']] }),
    n('gmf', { type: 'function', name: 'güvenlik modları', func: modOkuFn, outputs: 1, libs: [{ var: 'http', module: 'http' }], x: 400, y: 500, wires: [['ctout']] }),
    n('gyi', { type: 'http in', name: 'POST /tema/api/guvenlik/:sid', url: '/tema/api/guvenlik/:sid', method: 'post', x: 170, y: 540, wires: [['ctgyf']] }),
    n('gyf', { type: 'function', name: 'güvenlik modu değiştir', func: modYazFn, outputs: 1, libs: [{ var: 'http', module: 'http' }], x: 400, y: 540, wires: [['ctout']] }),
    n('sli', { type: 'http in', name: 'GET /tema/api/sahne-log', url: '/tema/api/sahne-log', method: 'get', x: 170, y: 580, wires: [['ctslf']] }),
    n('sji', { type: 'inject', name: '20 sn', props: [], repeat: '20', crontab: '', once: true, onceDelay: '6', topic: '', x: 150, y: 620, wires: [['ctsjf']] }),
    n('sjf', { type: 'function', name: 'tablet şarj izle', func: sarjIzle, outputs: 0, libs: [{ var: 'http', module: 'http' }, { var: 'fs', module: 'fs' }], x: 400, y: 620, wires: [] }),
    n('slf', { type: 'function', name: 'iHost sahne günlüğü', func: logFn, outputs: 1, libs: [{ var: 'http', module: 'http' }, { var: 'fs', module: 'fs' }], x: 400, y: 580, wires: [['ctout']] }),
    n('ysi', { type: 'inject', name: '30 sn', props: [], repeat: '30', crontab: '', once: true, onceDelay: '10', topic: '', x: 150, y: 720, wires: [['ctysf']] }),
    n('ysf', { type: 'function', name: 'iHost/modem yeniden başlama izle', func: sistemIzle, outputs: 0, libs: [{ var: 'http', module: 'http' }, { var: 'fs', module: 'fs' }, { var: 'os', module: 'os' }], x: 420, y: 720, wires: [] }),
    n('gti', { type: 'inject', name: '10 dk', props: [], repeat: '600', crontab: '', once: true, onceDelay: '8', topic: '', x: 150, y: 640, wires: [['ctgtf']] }),
    n('gtf', { type: 'function', name: 'ölçüm geçmişi topla', func: gecmisTopla, outputs: 0, libs: [{ var: 'http', module: 'http' }], x: 400, y: 640, wires: [] }),
    n('goi', { type: 'http in', name: 'GET /tema/api/gecmis', url: '/tema/api/gecmis', method: 'get', x: 170, y: 680, wires: [['ctgof']] }),
    n('gof', { type: 'function', name: 'ölçüm geçmişi', func: gecmisOku, outputs: 1, x: 400, y: 680, wires: [['ctout']] }),
    n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 720, y: 100, wires: [] }),
  ],
};
fs.writeFileSync(new URL('./flow.json', import.meta.url), JSON.stringify(flow, null, 1));
console.log('flow.json yazıldı, düğüm:', flow.nodes.length);
