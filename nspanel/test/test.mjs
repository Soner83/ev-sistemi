// NSPanel testleri. Hiçbir cihaza komut göndermez.
// Canlı veri: yalnız GET /panel/api/devices (okuma). Komut testleri sahte yerel sunucuya gider.
// Çalıştır: node test/test.mjs
import { readFileSync, writeFileSync } from 'fs';
import http from 'http';
const kok = new URL('../', import.meta.url);
const oku = (p) => readFileSync(new URL(p, kok), 'utf8');
let gecen = 0, kalan = 0;
const t = (ad, kosul, ek = '') => { if (kosul) { gecen++; console.log('  ✓', ad); } else { kalan++; console.log('  ✗', ad, ek); } };

const NSP = new Function(oku('node-red/mantik.js') + '\nreturn NSP;')();
const UI = JSON.parse(oku('tjc/arayuz.json'));
const BERRY = oku('berry/soner_nspanel.be');

// ---- Veri: canlı liste (salt okunur), olmazsa kayıtlı kopya ----
let liste;
try {
  const r = await fetch('http://192.168.1.112:1880/panel/api/devices', { signal: AbortSignal.timeout(8000) });
  liste = await r.json();
  writeFileSync(new URL('test/ornek-liste.json', kok), JSON.stringify(liste));
  console.log('Canlı liste okundu:', liste.data.device_list.length, 'kayıt');
} catch { liste = JSON.parse(oku('test/ornek-liste.json')); console.log('Kayıtlı liste kullanıldı'); }

console.log('\n1) Cihaz eşleme');
for (const [k, c] of Object.entries(NSP.CIHAZ)) {
  const d = liste.data.device_list.find(x => x.serial_number === c.sn);
  t(`${k} iHost'ta var (${d ? d.name.trim() : '-'})`, !!d);
  if (d && c.tur === 'kanal') t(`${k} kanal ${c.k} var`, d.capabilities.some(x => x.capability === 'toggle' && x.name === c.k));
  if (d && c.tur === 'perde') t(`${k} perde kontrolü var`, d.capabilities.some(x => x.capability === 'motor-control'));
}
t('Cosa sıcaklık cihazı var', liste.data.device_list.some(x => x.serial_number === NSP.SICAKLIK_SN));

console.log('\n2) Durum');
const d = NSP.durum(liste);
console.log('   ', JSON.stringify(d));
t('ok=1', d.ok === 1);
t('6 LED durumu', d.led.length === 6 && d.led.every(v => [-1, 0, 1].includes(v)));
t('2 perde açıklığı 0..100', d.perde.length === 2 && d.perde.every(v => v >= -1 && v <= 100));
t('sıcaklık virgüllü (ör. 21,4)', /^-?\d+,\d$/.test(d.sic || ''));
t('nem tam sayı', Number.isInteger(d.nem));
t('boş liste → ok=0', NSP.durum({}).ok === 0);
const sahte = JSON.parse(JSON.stringify(liste));
sahte.data.device_list.find(x => x.serial_number === NSP.CIHAZ.hol.sn).online = false;
t('çevrimdışı cihaz → -1', NSP.durum(sahte).hol === -1);
const pl = JSON.parse(JSON.stringify(liste));
pl.data.device_list.find(x => x.serial_number === NSP.CIHAZ.p1.sn).state.percentage = { percentage: 30 };
t('perde %30 kapalı → %70 açık', NSP.durum(pl).perde[0] === 70);

console.log('\n3) Komut planı (ekrandaki her anahtar)');
for (const a of UI.anahtarlar) {
  if (a === 'avize1' || a === 'avize2') { t(`${a} → Berry'de yerel röle`, BERRY.includes(`a == "${a}"`)); continue; }
  const p = NSP.plan(a, liste);
  t(`${a} → ${p.is ? p.is.length + ' komut' : p.hata}`, !!p.is && p.is.length > 0);
}
const hk = NSP.plan('hepsikapat', liste).is;
const mut = hk.find(x => x.sn === NSP.CIHAZ.mutfak.sn);
t('hepsikapat: Mutfak k1 + k2 tek komutta', mut && mut.state.toggle['1'].toggleState === 'off' && mut.state.toggle['2'].toggleState === 'off');
t('hepsikapat: 8 cihaz, hepsi kapat', hk.length === 8 && hk.every(x => JSON.stringify(x.state).includes('"off"')));
t('hepsikapat perdeye dokunmaz', !hk.some(x => x.sn === NSP.CIHAZ.p1.sn));
const p12 = NSP.plan('p12_kapat', liste).is;
t('p12_kapat: iki perde close', p12.length === 2 && p12.every(x => x.state['motor-control'].motorControl === 'close'));
t('p1_dur: stop', NSP.plan('p1_dur', liste).is[0].state['motor-control'].motorControl === 'stop');
const holAcik = NSP.acikMi ? null : d.hol;
const holPlan = NSP.plan('hol', liste).is[0].state.power.powerState;
t('hol değiştir: tersine çevirir', holPlan === (d.hol === 1 ? 'off' : 'on'));
t('çevrimdışı cihaz değiştirilmez', !!NSP.plan('hol', sahte).hata);
t('bilinmeyen anahtar reddedilir', !!NSP.plan('alarm', liste).hata);
t('izin: 192.168.1.50', NSP.izinli('::ffff:192.168.1.50'));
t('izin yok: 10.0.0.5', !NSP.izinli('10.0.0.5'));
const izinliAnahtar = new Set(['power', 'toggle', 'motor-control']);
t('yalnız izinli durum anahtarları', UI.anahtarlar.filter(a => !a.startsWith('avize')).every(a => NSP.plan(a, liste).is.every(x => Object.keys(x.state).every(k => izinliAnahtar.has(k)))));

console.log('\n4) Node-RED işlevleri (sahte sunucu, gerçek cihaz yok)');
const flow = JSON.parse(oku('node-red/flow.json'));
const gelen = [];
const sunucu = http.createServer((q, s) => {
  let b = ''; q.on('data', x => b += x); q.on('end', () => {
    gelen.push({ y: q.method, yol: q.url, b: b ? JSON.parse(b) : null });
    s.setHeader('content-type', 'application/json');
    if (q.method === 'GET' && q.url === '/panel/api/devices') return s.end(JSON.stringify(liste));
    if (q.method === 'PUT' && q.url.startsWith('/panel/api/devices/')) return s.end('{"error":0}');
    s.statusCode = 404; s.end('{}');
  });
});
await new Promise(r => sunucu.listen(0, '127.0.0.1', r));
const port = sunucu.address().port;
const sahteHttp = { request: (o, cb) => http.request({ ...o, port }, cb) };
const AF = Object.getPrototypeOf(async function () {}).constructor;
const calistir = async (ad, msg) => {
  const n = flow.find(x => x.type === 'function' && x.name === ad);
  const ctx = new Map();
  const f = new AF('msg', 'node', 'context', 'http', 'fs', n.func);
  return f(msg, { warn() {}, status() {} }, { get: k => ctx.get(k), set: (k, v) => ctx.set(k, v) }, sahteHttp, { readFileSync() { throw new Error('yok'); } });
};
t('ayrı sekme, mevcut sekme id\'si kullanılmıyor', flow[0].type === 'tab' && flow[0].label === 'NSPanel' && flow.every(n => n.id === flow[0].id || n.z === flow[0].id));
t('yalnız /nspanel/ adresleri', flow.filter(n => n.type === 'http in').every(n => n.url.startsWith('/nspanel/')));
let m = await calistir('durum', { req: { ip: '192.168.1.20' } });
t('durum 200 + ok=1', m.statusCode === 200 && m.payload.ok === 1);
gelen.length = 0;
m = await calistir('komut', { req: { ip: '192.168.1.20' }, payload: { a: 'hepsikapat' } });
const putlar = gelen.filter(x => x.y === 'PUT');
t('komut hepsikapat 200, 8 PUT', m.statusCode === 200 && putlar.length === 8, JSON.stringify(m.payload));
t('PUT gövdesi {state:...}', putlar.every(x => x.b && x.b.state));
gelen.length = 0;
m = await calistir('komut', { req: { ip: '10.0.0.9' }, payload: { a: 'hol' } });
t('dış adres 403, istek yok', m.statusCode === 403 && gelen.length === 0);
m = await calistir('komut', { req: { ip: '192.168.1.20' }, payload: { a: 'x; rm' } });
t('bozuk anahtar 400', m.statusCode === 400);
m = await calistir('tft oku', {});
t('tft yokken 404', m.statusCode === 404);
sunucu.close();

console.log('\n5) Ekran – sürücü uyumu');
const sayfa = Object.fromEntries(UI.sayfalar.map(s => [s.ad, new Map(s.bilesen.filter(b => b.ad).map(b => [b.ad, b]))]));
const yazilan = {
  ana: ['q_av1', 's_av1', 'q_av2', 's_av2', 'q_hol', 's_hol', 'q_mut', 's_mut', 'q_yem', 's_yem', 'q_per', 's_per', 'q_led', 's_led', 't_sic', 't_nem', 't_saat', 't_tarih'],
  led: [...[0, 1, 2, 3, 4, 5].flatMap(i => ['q_led' + i, 's_led' + i]), 't_saat'],
  perde: ['j_p1', 'j_p2', 's_p1', 's_p2', 't_saat'],
  gece: ['t_saat', 't_tarih', 't_sic'],
};
for (const [s, adlar] of Object.entries(yazilan)) { const eksik = adlar.filter(a => !sayfa[s].has(a)); t(`${s}: sürücünün yazdığı ${adlar.length} bileşen ekranda var`, !eksik.length, eksik.join(',')); }
for (const s of ['ana', 'perde', 'led', 'gece']) t(`Berry "${s}" sayfasını tanıyor`, BERRY.includes(`self.sayfa == "${s}"`) || s === 'ana');
// Yazı sığıyor mu (yaklaşık: harf genişliği = 0,58 × boy)
const ornek = { s_: ['Kapalı', 'Açık', 'Yok', '6 açık'], s_p: ['%100 açık', 'Kapalı', 'Yok'], t_tarih: ['30 Ağustos Cumartesi'], t_sic: ['21,4°', '-5,0°', '21,4° · Nem %62'], t_nem: ['Nem %100'], t_saat: ['23:59'] };
for (const s of UI.sayfalar) for (const b of s.bilesen) {
  if (b.tur !== 't') continue;
  const anahtar = /^s_p\d/.test(b.ad) ? 's_p' : b.ad.startsWith('s_') ? 's_' : b.ad;
  const liste2 = (ornek[anahtar] || []).filter(x => s.ad === 'gece' || !x.includes('·'));
  for (const yz of liste2) {
    const f = UI.font[b.font];
    const gen = [...yz].length * f.boy * 0.58;
    if (gen > b.w || [...yz].length > (b.txt_maxl || 99)) t(`${s.ad}.${b.ad} "${yz}" sığmıyor (${Math.round(gen)}>${b.w})`, false);
    for (const ch of yz) if (!f.karakterler.includes(ch)) t(`${s.ad}.${b.ad} "${ch}" yazı tipinde yok`, false);
  }
}
t('dinamik yazılar sığıyor ve yazı tiplerinde var (hata yoksa)', true);

console.log('\n6) Türkçe karakter dönüşümü (Berry tr() eşlemesi, iso-8859-9 ile çapraz kontrol)');
// Berry'deki eşlemenin JS kopyası
const tr = (s) => { const g = Buffer.from(s, 'utf8'), r = []; for (let i = 0; i < g.length;) { const c = g[i]; if (c < 0x80) { r.push(c); i++; continue; } const c2 = g[i + 1]; let o = 0x3f; if (c === 0xc3) o = c2 + 0x40; else if (c === 0xc2) o = c2; else if (c === 0xc4) o = { 0x9e: 0xd0, 0x9f: 0xf0, 0xb0: 0xdd, 0xb1: 0xfd }[c2] ?? 0x3f; else if (c === 0xc5) o = { 0x9e: 0xde, 0x9f: 0xfe }[c2] ?? 0x3f; r.push(o); i += 2; } return Buffer.from(r); };
const dec = new TextDecoder('iso-8859-9');
const metin = 'ÇĞİÖŞÜçğıöşü°· ' + UI.gunler.join(' ') + ' ' + UI.aylar.join(' ');
t('UTF-8 → iso-8859-9 → geri aynı', dec.decode(tr(metin)) === metin, dec.decode(tr(metin)));
t('Berry dosyasında aynı eşleme', ['0xD0', '0xF0', '0xDD', '0xFD', '0xDE', '0xFE', 'c2 + 0x40'].every(x => BERRY.includes(x)));
for (const f of UI.font) t(`yazı tipi ${f.ad}: tüm karakterler iso-8859-9`, [...f.karakterler].every(ch => dec.decode(Buffer.from([...new TextEncoder().encode(ch)].length === 1 ? [ch.charCodeAt(0)] : tr(ch))) === ch));

console.log('\n7) Berry kaba sözdizimi denetimi (yorumlayıcı yok; blok sayımı)');
const temiz = BERRY.split('\n').map(l => l.replace(/"([^"\\]|\\.)*"/g, '""').replace(/#.*/, ''));
let acilan = 0, kapanan = 0;
for (const l of temiz) {
  const ac = (l.match(/\b(class|def|if|for|while|try)\b/g) || []).length;
  acilan += ac; kapanan += (l.match(/\bend\b/g) || []).length;
}
t(`blok açılış ${acilan} = kapanış ${kapanan}`, acilan === kapanan);
t('çift tırnaklar dengeli', BERRY.split('\n').every(l => ((l.replace(/\\"/g, '').replace(/"[^"]*"/g, '').replace(/#.*/, '').match(/"/g) || []).length) === 0));

console.log(`\nSONUÇ: ${gecen} geçti, ${kalan} kaldı`);
process.exit(kalan ? 1 : 0);
