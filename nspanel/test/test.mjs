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

console.log('\n3b) LED eşleşmeleri (kullanıcı seçimi: 5 LED cihazı + Mutfak anahtarı k2)');
const DL = liste.data.device_list;
const BEKLENEN_LED = [
  ['led0', 'TV LED', '2b24da63-d203-460d-a6ca-b073ebad7d48', null],
  ['led1', 'PERDE LED', '15eb0f13-44c2-4741-8e6d-2a1b3122942b', null],
  ['led2', 'MUTFAK LED', '944b8891-8c32-441d-9689-f3a8984f206f', null],
  ['led3', 'MUTFAK LED', '84b80651-91d5-4ba8-88ef-e13b001b1aa4', '2'],
  ['led4', 'KAPI ÜSTÜ LED', 'f74b834b-8d17-4b03-a003-c364b766f98c', null],
  ['led5', 'ÇOCUK O. LED', '0xa4c138086eefffff', null],
];
for (const [k, ad, sn, kanal] of BEKLENEN_LED) {
  const c = NSP.CIHAZ[k], dv = DL.find(x => x.serial_number === sn);
  const iHostAd = dv ? (kanal ? (dv.toggle_names || {})[kanal] : dv.name) : '';
  t(`${k} = ${ad}${kanal ? ' (kanal ' + kanal + ')' : ''} → iHost "${(iHostAd || '').trim()}"`, c.sn === sn && (c.k || null) === kanal && (iHostAd || '').includes(ad));
}
const ledAnahtar = NSP.LEDLER.map(k => NSP.CIHAZ[k].sn + '#' + (NSP.CIHAZ[k].k || '-'));
t('6 LED, tekrar yok (cihaz+kanal benzersiz)', NSP.LEDLER.length === 6 && new Set(ledAnahtar).size === 6);
t('MUTFAK LED ve MUTFAK LED 2 farklı iHost cihazları', NSP.CIHAZ.led2.sn !== NSP.CIHAZ.led3.sn);
t('MUTFAK LED 2, Mutfak lambasıyla (k1) çakışmıyor', NSP.CIHAZ.led3.sn === NSP.CIHAZ.mutfak.sn && NSP.CIHAZ.led3.k !== NSP.CIHAZ.mutfak.k);
t('Oturma Odası anahtarı (68ce…) hiçbir eşlemede yok', !Object.values(NSP.CIHAZ).some(c => c.sn.startsWith('68ce3dd1')));
const ekranLed = UI.sayfalar.find(s => s.ad === 'led').bilesen.filter(b => /^q_led\d$/.test(b.ad)).map(b => b.cizim.etiket);
t('Ekrandaki sıra: ' + ekranLed.join(', '), JSON.stringify(ekranLed) === JSON.stringify(['TV LED', 'PERDE LED', 'MUTFAK LED', 'MUTFAK LED 2', 'KAPI ÜSTÜ LED', 'ÇOCUK ODASI LED']));
for (let i = 0; i < 6; i++) { const p = NSP.plan('led' + i, liste).is; t(`led${i} dokunuşu yalnız kendi cihazına gider`, p.length === 1 && p[0].sn === NSP.CIHAZ['led' + i].sn && (!NSP.CIHAZ['led' + i].k || Object.keys(p[0].state.toggle).join() === NSP.CIHAZ['led' + i].k)); }

console.log('\n3c) HEPSİNİ KAPAT kapsamı');
const HK = NSP.plan('hepsikapat', liste).is;
const BEKLENEN_HK = {
  '6d8f39cc-4781-4a65-9e06-6364e66a2428': { power: { powerState: 'off' } },                                    // HOL
  '84b80651-91d5-4ba8-88ef-e13b001b1aa4': { toggle: { 1: { toggleState: 'off' }, 2: { toggleState: 'off' } } }, // MUTFAK k1 + MUTFAK LED 2 (k2)
  'd27e2a5a-8adb-49e9-9331-c43b67c025de': { power: { powerState: 'off' } },                                    // YEMEK ODASI
  '2b24da63-d203-460d-a6ca-b073ebad7d48': { power: { powerState: 'off' } },                                    // TV LED
  '15eb0f13-44c2-4741-8e6d-2a1b3122942b': { power: { powerState: 'off' } },                                    // PERDE LED
  '944b8891-8c32-441d-9689-f3a8984f206f': { power: { powerState: 'off' } },                                    // MUTFAK LED
  'f74b834b-8d17-4b03-a003-c364b766f98c': { power: { powerState: 'off' } },                                    // KAPI ÜSTÜ LED
  '0xa4c138086eefffff': { power: { powerState: 'off' } },                                                       // ÇOCUK O. LED
};
const adi = (sn) => (DL.find(x => x.serial_number === sn) || {}).name?.trim();
console.log('    Gönderilecek iHost komutları:');
HK.forEach((x, i) => console.log(`     ${i + 1}. ${adi(x.sn)}  ${JSON.stringify(x.state)}`));
console.log('     + panel içinde: Röle 1 (AVİZE 1) kapat, Röle 2 (AVİZE 2) kapat');
t('tam 8 iHost komutu', HK.length === 8);
t('komutlar beklenen cihaz ve durumla birebir aynı', HK.every(x => JSON.stringify(x.state) === JSON.stringify(BEKLENEN_HK[x.sn])) && Object.keys(BEKLENEN_HK).every(sn => HK.some(x => x.sn === sn)));
t('perdelere komut YOK', !HK.some(x => x.sn === NSP.CIHAZ.p1.sn || x.sn === NSP.CIHAZ.p2.sn || x.state['motor-control']));
t('hiçbir komut "on" değil', !JSON.stringify(HK).includes('"on"'));
t('Oturma Odası anahtarına komut yok', !HK.some(x => x.sn.startsWith('68ce3dd1')));
const kapsanan = ['hol', 'mutfak', 'yemek', ...NSP.LEDLER].every(k => { const c = NSP.CIHAZ[k]; const x = HK.find(y => y.sn === c.sn); return x && (c.k ? x.state.toggle[c.k].toggleState === 'off' : x.state.power.powerState === 'off'); });
t('HOL, MUTFAK, YEMEK ODASI ve 6 LED\'in hepsi kapsamda (9 çıkış)', kapsanan);
const blok = BERRY.slice(BERRY.indexOf('if a == "hepsikapat"'), BERRY.indexOf('self.komut(a)'));
t('Berry: iki avize (röle 1 ve 2) kapatılıyor', blok.includes('tasmota.set_power(0, false)') && blok.includes('tasmota.set_power(1, false)'));
t('Ekrandaki HEPSİNİ KAPAT tuşu "hepsikapat" gönderiyor', UI.sayfalar[0].bilesen.find(b => b.ad === 'b_hep').olay.serbest.includes('prints "D:hepsikapat",0'));
t('Perde sayfası komutları HEPSİNİ KAPAT\'ta kullanılmıyor (yalnız p1/p2/p12 tuşları)', UI.anahtarlar.filter(a => /^p(1|2|12)_/.test(a)).length === 9);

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

console.log('\n6) Türkçe karakter aktarımı (Berry tr(), ekran projesi UTF-8)');
// Berry'deki tr() mantığının JS kopyası (aynı izinli çok baytlı diziler)
const IZIN = { 0xc3: [0x87, 0x96, 0x9c, 0xa7, 0xb6, 0xbc], 0xc4: [0x9e, 0x9f, 0xb0, 0xb1], 0xc5: [0x9e, 0x9f], 0xc2: [0xb0, 0xb7] };
const tr = (s) => { const g = Buffer.from(s, 'utf8'), r = []; const n = g.length; for (let i = 0; i < n;) { const c = g[i]; if (c < 0x80) { r.push(c); i++; continue; } const u = c >= 0xf0 ? 4 : c >= 0xe0 ? 3 : c >= 0xc0 ? 2 : 1; let ok = false; if (u === 2 && i + 1 < n) { const c2 = g[i + 1]; ok = (IZIN[c] || []).includes(c2); if (ok) r.push(c, c2); } if (!ok) r.push(0x3f); i += u; } return Buffer.from(r); };
const dec = new TextDecoder('utf-8', { fatal: true });
const metin = 'ÇĞİÖŞÜçğıöşü°· ' + UI.gunler.join(' ') + ' ' + UI.aylar.join(' ');
t('UTF-8 metin bayt bayt AYNI geçer (çift kodlama yok)', Buffer.compare(tr(metin), Buffer.from(metin, 'utf8')) === 0);
t('çıktı geçerli UTF-8 ve metinle aynı', dec.decode(tr(metin)) === metin, dec.decode(tr(metin)));
for (const ch of 'şıçŞÇİöüğ') t(`harf "${ch}" doğru aktarılıyor (2 bayt)`, dec.decode(tr('x' + ch + 'y')) === 'x' + ch + 'y' && tr(ch).length === 2);
t('"İ" (U+0130) = C4 B0', tr('İ').equals(Buffer.from([0xc4, 0xb0])));
t('"ı" (U+0131) = C4 B1', tr('ı').equals(Buffer.from([0xc4, 0xb1])));
t('çift kodlama oluşmadı (Ã Ä Å Â kalıntısı yok)', !/[ÃÄÅÂ]/.test(dec.decode(tr(metin))));
t('ASCII komut aynen geçer', tr('t_sic.txt="21,4°"').toString('utf8') === 't_sic.txt="21,4°"');
t('ekran komutu: Türkçe + ASCII karışık', dec.decode(tr('s_led0.txt="Açık"')) === 's_led0.txt="Açık"');
t('ekranda olmayan harf "?" olur (é)', dec.decode(tr('aéb')) === 'a?b');
t('emoji (4 bayt) tek "?" olur', dec.decode(tr('a😀b')) === 'a?b');
t('3 baytlık karakter (€) tek "?" olur', dec.decode(tr('a€b')) === 'a?b');
t('yarım dizi (sonda tek C4 baytı) çökmez, "?" olur', tr(Buffer.from([0x61, 0xc4]).toString('latin1')).length >= 1);
t('boş metin boş çıkar', tr('').length === 0);
t('çıktı her zaman geçerli UTF-8', ['aéb', 'a😀b', 'a€b', 'ÇĞİÖŞÜçğıöşü', 'ǅ', '中'].every(x => { try { dec.decode(tr(x)); return true; } catch { return false; } }));
for (const f of UI.font) t(`yazı tipi ${f.ad}: her karakter aynen geçer`, [...f.karakterler].every(ch => dec.decode(tr(ch)) === ch));
t('Berry dosyasında iso-8859-9 sabitleri kalmadı', !['o = 0xD0', 'o = 0xF0', 'o = 0xDD', 'o = 0xFD', 'o = 0xDE', 'o = 0xFE', 'c2 + 0x40', 'o = c2', 'r.add(o, 1)', 'iso-8859-9 (Türkçe)'].some(x => BERRY.includes(x)));
t('Berry dosyasında izinli diziler JS ile aynı', Object.entries(IZIN).every(([c, l]) => BERRY.includes('c == 0x' + Number(c).toString(16).toUpperCase().padStart(2, '0')) && l.every(x => BERRY.includes('0x' + x.toString(16).toUpperCase()))));
t('Berry: gonder() hâlâ tr() çağırıp FFFFFF ekliyor', /var b = self\.tr\(komut\)\s+b \+= bytes\("FFFFFF"\)/.test(BERRY));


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
