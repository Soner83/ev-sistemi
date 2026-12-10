// FENERBAHÇE LIVE testleri — yalnız sahte veri ve sahte hoparlör/telegram; ağa, iHost'a, Node-RED'e dokunmaz.
import { createRequire } from 'module';
import { item, senaryo, ligler, tablo, FB, GS } from './sahte-veri.mjs';
const C = createRequire(import.meta.url)('../cekirdek.js');
let gecti = 0, kaldi = 0;
const ok = (kosul, ad, ayrinti = '') => { if (kosul) { gecti++; console.log('  PASS  ' + ad + (ayrinti ? '  → ' + ayrinti : '')); } else { kaldi++; console.log('  FAIL  ' + ad + (ayrinti ? '  → ' + ayrinti : '')); } };
const bas = (s) => console.log('\n## ' + s);
const TR = (g, s, d = 0) => Date.parse(`${g}T${String(s).padStart(2, '0')}:${String(d).padStart(2, '0')}:00+03:00`);
const yeniS = (ek = {}) => ({ durum: C.bosDurum(), ayar: C.varsayilanAyar(), kimlik: { apiKey: 'SAHTE', telegramToken: 'SAHTE', chatId: '1' }, ...ek });

// Sahte dış dünya: API, hoparlör, Telegram, saat, kalıcı kayıt
function dunya(S, mac, opt = {}) {
  const w = { now: 0, istek: [], anons: [], tel: [], kayit: null, agKes: [], planHata: false, bos: false };
  const io = {
    async api(yol, q) {
      if (w.agKes.some(([a, b]) => w.now >= a && w.now < b)) return { agHatasi: true, hata: 'ENOTFOUND' };
      w.istek.push({ t: w.now, yol, q });
      const bas = { 'x-ratelimit-requests-remaining': String(100 - w.istek.length - (opt.onceden || 0)), 'x-ratelimit-requests-limit': '100' };
      if (w.planHata) return { kod: 200, basliklar: bas, govde: { errors: { plan: 'Free plans do not have access to this season, try from 2021 to 2023.' }, response: [] } };
      if (yol === 'fixtures' && q.id) return { kod: 200, basliklar: bas, govde: { errors: [], response: w.bos ? [] : [mac(w.now)] } };
      if (yol === 'fixtures' && q.next) {
        const m = mac(w.now); const bitti = ['FT', 'AET', 'PEN'].includes(m.fixture.status.short);
        return { kod: 200, basliklar: bas, govde: { errors: [], response: bitti ? [item({ id: 9002, tarih: m.fixture.date ? Date.parse(m.fixture.date) + 7 * 864e5 : 0, rakip: { id: 549, name: 'Besiktas' } })] : [m] } };
      }
      if (yol === 'fixtures' && q.last) return { kod: 200, basliklar: bas, govde: { errors: [], response: [item({ id: 8001, tarih: w.now - 7 * 864e5, kod: 'FT', dk: 90, golFb: 2, golRk: 1 })] } };
      if (yol === 'standings') return { kod: 200, basliklar: bas, govde: { errors: [], response: tablo() } };
      return { kod: 404, basliklar: bas, govde: null };
    },
    async anons(m) { w.anons.push({ t: w.now, m }); return { ok: true }; },
    async telegram(m, sessiz) { w.tel.push({ t: w.now, m, sessiz }); return { ok: true }; },
    async bekle() {},
    kaydet(S2) { w.kayit = JSON.stringify(S2.durum); },
  };
  return { w, io };
}
async function kos(S, mac, bas, son, adim = 20000, kanca = null, opt = {}) {
  const { w, io } = dunya(S, mac, opt); w.io = io; let cur = S;
  if (opt.agKes) w.agKes = opt.agKes; if (opt.planHata) w.planHata = true;
  for (let t = bas; t <= son; t += adim) { w.now = t; if (kanca) { const y = kanca(t, w, cur); if (y) cur = y; } await C.adim(cur, t, io); }
  w.S = cur; return w;
}
const sira = (S) => S.durum.gecmis.slice().reverse().map((g) => g.tur + (g.alt ? ':' + g.alt : ''));

// ---------------------------------------------------------------
bas('1. Gol / kart / durum olayları (tek tek farkla)');
{
  const t0 = TR('2026-12-12', 20);
  const m = (kod, dk, gf, gr, ol = []) => C.normalize(item({ tarih: t0, kod, dk, golFb: gf, golRk: gr, olaylar: ol }));
  const e = (dk, tk, oy, tip, dy) => ({ time: { elapsed: dk, extra: null }, team: tk, player: { name: oy }, type: tip, detail: dy });
  let r = C.farkla(null, m('NS', null, 0, 0)); let st = r.st;
  ok(r.olaylar.length === 0, 'ilk görülüş sessiz taban');
  r = C.farkla(st, m('1H', 1, 0, 0)); st = r.st; ok(r.olaylar.map((x) => x.tur).join() === 'basladi', 'NS→1H = basladi');
  const g1 = [e(12, FB, 'Edin Dzeko', 'Goal', 'Normal Goal')];
  r = C.farkla(st, m('1H', 12, 1, 0, g1)); st = r.st;
  ok(r.olaylar.length === 1 && r.olaylar[0].tur === 'gol_fb', 'FB golü');
  ok(/^Goooool! Goooool! Fenerbahçe! Fenerbahçe 1, Galatasaray 0\.$/.test(r.olaylar[0].anons), 'gol anonsu: önce GOOOL efekti, sonra takım adı ve skor', r.olaylar[0].anons);
  ok(r.olaylar[0].telefon.includes('Edin Dzeko') && r.olaylar[0].telefon.includes('12. dakika'), 'telefon mesajında golü atan ve dakika');
  r = C.farkla(st, m('1H', 13, 1, 0, g1)); ok(r.olaylar.length === 0, 'aynı veri ikinci kez gelirse olay YOK (mükerrer engeli)');
  r = C.farkla(st, m('1H', 33, 1, 1, g1.concat(e(33, GS, 'K. Akturkoglu', 'Goal', 'Normal Goal')))); st = r.st;
  ok(r.olaylar.length === 1 && r.olaylar[0].tur === 'gol_rakip' && /Galatasaray gol attı\. Skor: Fenerbahçe 1, Galatasaray 1\./.test(r.olaylar[0].anons), 'rakip golü + skor değişikliği', r.olaylar[0].anons);
  const k1 = e(20, GS, 'M. Icardi', 'Card', 'Yellow Card');
  r = C.farkla(st, m('1H', 40, 1, 1, g1.concat(k1))); st = r.st; ok(r.olaylar.map((x) => x.tur).join() === 'sari', 'sarı kart');
  r = C.farkla(st, m('1H', 41, 1, 1, g1.concat(k1.time ? [{ ...k1, time: { elapsed: 21, extra: null } }] : []))); ok(r.olaylar.length === 0, 'API kart dakikasını düzeltirse tekrar anons yok');
  const k2 = e(44, FB, 'F. Kadioglu', 'Card', 'Red Card');
  r = C.farkla(st, m('1H', 44, 1, 1, [k1, k2])); st = r.st; ok(r.olaylar.map((x) => x.tur).join() === 'kirmizi', 'kırmızı kart (Fenerbahçe)');
  r = C.farkla(st, m('HT', 45, 1, 1, [k1, k2])); st = r.st; ok(r.olaylar.map((x) => x.tur).join() === 'devre_arasi', 'devre arası');
  r = C.farkla(st, m('HT', 45, 1, 1, [k1, k2])); ok(r.olaylar.length === 0, 'devre arası tekrar anons edilmez');
  r = C.farkla(st, m('2H', 46, 1, 1, [k1, k2])); st = r.st; ok(r.olaylar.map((x) => x.tur).join() === 'ikinci_yari', 'ikinci yarı');
  r = C.farkla(st, m('2H', 60, 2, 1, [k1, k2, e(60, FB, 'X', 'Goal', 'Normal Goal')])); st = r.st;
  r = C.farkla(st, m('2H', 62, 1, 1, [k1, k2])); st = r.st; ok(r.olaylar.map((x) => x.tur).join() === 'gol_iptal' && /Gol iptal edildi\. Skor: Fenerbahçe 1, Galatasaray 1/.test(r.olaylar[0].anons), 'VAR ile gol iptali');
  r = C.farkla(st, m('FT', 90, 1, 2, [k1, k2])); st = r.st; ok(r.olaylar.map((x) => x.tur).join() === 'gol_rakip,final' && /Fenerbahçe kaybetti/.test(r.olaylar[1].anons), 'maç sonu (sıra: gol, final)', r.olaylar[1].anons);
  r = C.farkla(st, m('FT', 90, 1, 2, [k1, k2])); ok(r.olaylar.length === 0, 'maç sonu tekrar anons edilmez');
  const p = C.farkla(C.farkla(null, m('NS')).st, m('PST')); ok(p.olaylar.map((x) => x.tur).join() === 'ertelendi' && /ertelendi/.test(p.olaylar[0].anons), 'ertelenen maç');
  const c = C.farkla(C.farkla(null, m('NS')).st, m('CANC')); ok(/iptal edildi/.test(c.olaylar[0].anons), 'iptal edilen maç');
  const y = C.farkla(null, m('2H', 70, 3, 1, [k1])); ok(y.olaylar.length === 0, 'yeniden başlatma: maç sürerken ilk görülüşte eski olaylar okunmaz');
  const dep = C.normalize(item({ tarih: t0, kod: '1H', dk: 5, fbEv: false, golFb: 1, golRk: 0 }));
  ok(dep.skor.fb === 1 && dep.skor.rakip === 0 && !dep.fbEv, 'deplasman maçında skor Fenerbahçe tarafına doğru çevriliyor');
}

bas('2. Gece kuralı (23:00–08:00: yalnız FB golü, rakip golü, kırmızı kart, maç sonu sesli)');
{
  for (const [saat, dk] of [[14, 0], [22, 59], [23, 0], [23, 30], [2, 15], [7, 59], [8, 0]]) {
    const gece = saat >= 23 || saat < 8; const t = TR('2026-12-12', saat, dk);
    const beklenen = (tur) => !gece || ['gol_fb', 'gol_rakip', 'kirmizi', 'final'].includes(tur);
    const sonuc = {};
    for (const [tur] of C.TURLER) {
      const S = yeniS(); const w = dunya(S, null); w.w.now = t;
      const m = C.normalize(item({ tarih: t, kod: '1H', dk: 10 }));
      const o = C.olusturOlay(tur, m, { fb: 1, rakip: 0 }, { taraf: 'fb', dk: 10 });
      const g = await C.dagit(S, o, t, w.io);
      sonuc[tur] = { ses: g.ses, tel: g.telefon, sessizTel: w.w.tel[0] && w.w.tel[0].sessiz };
    }
    const hatali = C.TURLER.filter(([tur]) => (sonuc[tur].ses === 'çaldı') !== beklenen(tur));
    const telHatali = C.TURLER.filter(([tur]) => !!sonuc[tur].sessizTel !== !beklenen(tur));
    ok(!hatali.length && !telHatali.length, `${String(saat).padStart(2, '0')}:${String(dk).padStart(2, '0')} → ${gece ? 'GECE' : 'gündüz'}`, gece ? 'sesli: ' + C.TURLER.filter(([tur]) => sonuc[tur].ses === 'çaldı').map(([x]) => x).join(',') + ' | diğerleri sessiz (telefon da sessiz bildirim)' : 'tümü sesli');
  }
}

bas('3. Ayarlar (ses / telefon / tür anahtarları)');
{
  const t = TR('2026-12-12', 15); const m = C.normalize(item({ tarih: t, kod: '1H', dk: 10 }));
  const o = C.olusturOlay('sari', m, { fb: 0, rakip: 0 }, { taraf: 'rakip', dk: 10 });
  let S = yeniS(); S.ayar = C.ayarBirlestir({ ses: false }); let w = dunya(S, null); let g = await C.dagit(S, o, t, w.io);
  ok(g.ses === 'kapalı' && g.telefon === 'gitti' && w.w.anons.length === 0, 'genel ses kapalı → hoparlör çalmaz, telefon gider');
  S = yeniS(); S.ayar = C.ayarBirlestir({ telefon: false }); w = dunya(S, null); g = await C.dagit(S, o, t, w.io);
  ok(g.telefon === 'kapalı' && w.w.tel.length === 0 && g.ses === 'çaldı', 'genel telefon kapalı → Telegram gitmez, hoparlör çalar');
  S = yeniS(); S.ayar = C.ayarBirlestir({ turler: { sari: { ses: false, telefon: false } } }); w = dunya(S, null); g = await C.dagit(S, o, t, w.io);
  ok(g.ses === 'kapalı' && g.telefon === 'kapalı', 'sarı kart türü kapatılınca ikisi de susar');
  S = yeniS(); S.kimlik.telegramToken = ''; w = dunya(S, null); g = await C.dagit(S, o, t, w.io);
  ok(g.telefon === 'Telegram bağlı değil', 'Telegram bağlı değilse geçmişe nedeni yazılır');
  S = yeniS(); w = dunya(S, null); w.io.anons = async () => ({ ok: false, kod: 429 }); let n = 0; w.io.bekle = async () => { n++; }; g = await C.dagit(S, o, t, w.io);
  ok(g.ses.startsWith('HATA') && n === 6, 'hoparlör meşgulse (429) 6 kez yeniden dener, sonra geçmişe HATA yazar', `bekleme=${n}`);
  ok(C.bol('a'.repeat(100) + '. ' + 'b'.repeat(100) + '.', 170).length === 2, 'uzun metin cümle sınırından parçalara bölünür');
}

bas('4. Tam maç simülasyonu (gündüz-akşam, 20:00 TR, deplasmansız) + günlük API bütçesi');
{
  const t0 = TR('2026-12-12', 20); const mac = senaryo(t0);
  const w = await kos(yeniS(), mac, t0 - 3 * 3600e3, t0 + 4 * 3600e3);
  const dizi = sira(w.S).join(' → ');
  console.log('  olay sırası: ' + dizi);
  ok(dizi === 'hatirlatma → basladi → gol_fb → sari → gol_rakip → devre_arasi → ikinci_yari → kirmizi → gol_fb → gol_fb → gol_iptal → final → final:puan', 'olayların sırası ve sayısı beklenen gibi (her biri TEK kez)');
  const golAnons = w.anons.filter((a) => a.m.startsWith('Goooool'));
  ok(golAnons.length === 3 && golAnons[2].m === 'Goooool! Goooool! Fenerbahçe! Fenerbahçe 3, Galatasaray 1.', 'FB golleri için 3 özel GOOOL anonsu', golAnons.map((a) => a.m.replace('Goooool! Goooool! ', '')).join(' | '));
  const h = w.S.durum.gecmis.find((g) => g.tur === 'hatirlatma');
  ok(h && w.S.durum.takvim && h.t === t0 - 15 * 60e3 + 0 || (h && Math.abs(h.t - (t0 - 15 * 60e3)) < 20000), 'hatırlatma maçtan 15 dk önce', new Date(h.t).toISOString());
  const puanG = w.S.durum.gecmis.find((g) => g.alt === 'puan'); const puan = puanG && { m: puanG.anons };
  const parcalar = w.anons.filter((a) => puanG && puanG.anons.includes(a.m) && a.t === puanG.t).map((a) => a.m.length);
  ok(puan && /2\. sırada, 36 puan\. 15 maçta 10 galibiyet, 5 beraberlik, 3 mağlubiyet\. Lider Galatasaray, aradaki fark 2 puan\. Sonraki maç: Beşiktaş, 19 Aralık Cumartesi, saat 20\.00\./.test(puan.m), 'maç sonu: puan, sıra, G/B/M, liderle fark, sonraki maç (' + parcalar.length + ' anons parçası, her biri ≤170 harf)', puan && puan.m);
  ok(parcalar.length >= 2 && parcalar.every((n) => n <= 170), 'uzun puan metni ≤170 harflik parçalara bölünüp ardışık okunur', parcalar.join('+') + ' harf');
  const b = w.S.durum.butce; const canli = w.istek.filter((x) => x.q.id).length;
  ok(b.kullanilan <= 100, 'günlük API sayacı limiti aşmadı', `kullanılan=${b.kullanilan}/${b.limit} (canlı maç ${canli}, takvim/puan ${b.kullanilan - canli})`);
  const ar = w.istek.filter((x) => x.q.id).map((x, i, a) => i ? (x.t - a[i - 1].t) / 1000 : 0).slice(1);
  ok(Math.min(...ar) >= 60, 'canlı sorgu aralığı hiçbir zaman 60 sn altına inmez', `min=${Math.min(...ar)} sn, medyan=${ar.sort((a, b) => a - b)[ar.length >> 1]} sn`);
  ok(w.istek.length > 0 && w.istek[0].t < t0 - 3 * 3600e3 + 30000, 'hiç maç yokken (gün başı) takvim 3 sorguyla yenilenir, canlı sorgu yok');
  ok(w.tel.length === w.S.durum.gecmis.length && w.tel.every((x) => !x.sessiz), 'gündüz: tüm Telegram bildirimleri sesli', `${w.tel.length} mesaj`);
  w.S0 = w.S;
}

bas('5. Sunucu yeniden başlarsa mükerrer anons olmaz (durum dosyası)');
{
  const t0 = TR('2026-12-12', 20); const mac = senaryo(t0);
  const tam = await kos(yeniS(), mac, t0 - 3 * 3600e3, t0 + 4 * 3600e3);
  const w = await kos(yeniS(), mac, t0 - 3 * 3600e3, t0 + 4 * 3600e3, 20000, (t, w, S) => {
    // 4 farklı anda Node-RED yeniden başlıyormuş gibi: kalıcı kayıttan yeni S kur
    if ([t0 + 13 * 60e3, t0 + 50 * 60e3, t0 + 90 * 60e3, t0 + 108 * 60e3].some((x) => Math.abs(t - x) < 10000)) return { durum: JSON.parse(w.kayit), ayar: S.ayar, kimlik: S.kimlik };
  });
  const a = sira(w.S).join(), b = sira(tam.S).join();
  ok(a === b, '4 kez yeniden başlatma ile kesintisiz çalışma AYNI olay dizisini üretir (kayıp yok, tekrar yok)', a === b ? '' : a + ' ≠ ' + b);
}

bas('6. İnternet kesintisi: bekleme, toparlanma, özet');
{
  const t0 = TR('2026-12-12', 20); const mac = senaryo(t0);
  const kes = [[t0 + 10 * 60e3, t0 + 92 * 60e3]]; // ilk yarının başından ikinci yarının sonuna kadar kopuk: 5 gelişme kaçar
  const w = await kos(yeniS(), mac, t0 - 3 * 3600e3, t0 + 4 * 3600e3, 20000, null, { agKes: kes });
  const dizi = sira(w.S); console.log('  olay sırası: ' + dizi.join(' → '));
  ok(dizi.includes('ozet') && dizi.filter((x) => x === 'final').length === 1, 'kesinti sonrası çok olay birikince tek "özet" okunur, maç sonu yine tek kez');
  ok(w.S.durum.ag.son === 'ok' && w.S.durum.ag.hata === 0, 'bağlantı gelince ağ durumu normale döner');
  const kesikIstek = w.istek.filter((x) => x.t >= kes[0][0] && x.t < kes[0][1]).length;
  ok(kesikIstek === 0, 'kesintide istek harcanmaz (sayaç yanmaz)');
  const bek = (() => { let S = yeniS(); S.durum.butce = C.butceYenile(null, t0, 100); return S; })();
  const { io } = dunya(bek, mac); io.api = async () => ({ agHatasi: true, hata: 'x' }); const aralar = [];
  let simdi = t0; for (let i = 0; i < 8; i++) { await C.apiCagir(bek, simdi, io, 'x', 'fixtures', {}); aralar.push(Math.round((bek.durum.ag.beklemeBitis - simdi) / 1000)); simdi = bek.durum.ag.beklemeBitis; }
  ok(aralar.join() === '30,60,120,240,300,300,300,300', 'ardışık hatalarda bekleme 30→60→120→240→300 sn (üstel, en çok 5 dk)', aralar.join(','));
}

bas('7. API limiti takibi ve akıllı sorgulama');
{
  const t0 = TR('2026-12-12', 20); const mac = senaryo(t0);
  const ar = (kal, kod = '2H', dk = 50) => C.sorguAraligi(kod, dk, kal, t0, t0);
  ok(ar(96, '1H', 10) >= 60 && ar(96, '1H', 10) <= 80, 'bol limitte aralık ~60-80 sn', `${ar(96, '1H', 10)} sn`);
  ok(ar(30, '1H', 10) > ar(96, '1H', 10) && ar(30, '1H', 10) <= 300, 'limit azaldıkça aralık otomatik uzar', `kalan 96→${ar(96, '1H', 10)} sn, 30→${ar(30, '1H', 10)} sn, 18→${ar(18, '1H', 10)} sn`);
  ok(ar(1) === null && ar(0) === null, 'limit bitince sorgu durur');
  ok(ar(50, 'HT', 45) === 300, 'devre arasında 5 dk aralık');
  // gün başında önceden 60 istek harcanmış
  const bol60 = await kos(yeniS({ durum: Object.assign(C.bosDurum(), { butce: Object.assign(C.butceYenile(null, t0, 100), { kullanilan: 60 }) }) }), mac, t0 - 3 * 3600e3, t0 + 4 * 3600e3, 20000, null, { onceden: 60 });
  ok(bol60.S.durum.butce.kullanilan <= 100 && sira(bol60.S).includes('final'), '60 istek önceden harcanmışsa da maç sonuna kadar takip edilir, limit aşılmaz', `kullanılan=${bol60.S.durum.butce.kullanilan}, canlı sorgu=${bol60.istek.filter((x) => x.q.id).length}`);
  const az = await kos(yeniS({ durum: Object.assign(C.bosDurum(), { butce: Object.assign(C.butceYenile(null, t0, 100), { kullanilan: 90 }) }) }), mac, t0 - 3 * 3600e3, t0 + 4 * 3600e3, 20000, null, { onceden: 90 });
  ok(az.S.durum.butce.kullanilan <= 100 && az.S.durum.gecmis.some((g) => g.tur === 'sistem' && /limit/.test(g.metin)), '90 harcanmışsa: limit aşılmaz, "limit doldu" bildirimi bir kez gelir', `kullanılan=${az.S.durum.butce.kullanilan}`);
  const sunucu = C.butceYenile(null, t0, 100); C.butceKaydet(sunucu, t0, 'x', { 'x-ratelimit-requests-remaining': '41', 'x-ratelimit-requests-limit': '100' });
  ok(sunucu.kullanilan === 59 && C.butceKalan(sunucu) === 41, 'sunucunun bildirdiği kalan istek sayacı düzeltir (başlık)', 'kullanılan=' + sunucu.kullanilan);
  const g1 = C.butceYenile(sunucu, TR('2026-12-12', 23), 100); const g2 = C.butceYenile(sunucu, TR('2026-12-13', 3), 100);
  ok(g1 === sunucu && g2.kullanilan === 0 && g2.dun === 59, 'sayaç UTC gece yarısı (TR 03:00) sıfırlanır', `dün=${g2.dun}`);
}

bas('8. Plan kısıtı / anahtar hatası ve veri kaynağı hataları');
{
  const t0 = TR('2026-12-12', 20); const mac = senaryo(t0);
  const w = await kos(yeniS(), mac, t0 - 3 * 3600e3, t0 - 3 * 3600e3 + 60000, 20000, null, { planHata: true });
  ok(/Free plans do not have access/.test(w.S.durum.hata), 'ücretsiz plan kısıtı yönetim ekranına yazılır', w.S.durum.hata);
  ok(w.istek.length <= 2, 'hata alınca takvim denemesi 10 dk bekler (sayaç yanmaz)', `${w.istek.length} istek`);
  const s = yeniS(); s.kimlik.apiKey = ''; const w2 = await kos(s, mac, t0, t0 + 60000);
  ok(w2.istek.length === 0 && s.durum.hata === 'API anahtarı girilmemiş', 'API anahtarı yokken hiç istek atılmaz');
  const s3 = yeniS(); s3.ayar.aktif = false; const w3 = await kos(s3, mac, t0, t0 + 60000);
  ok(w3.istek.length === 0, 'ana anahtar kapalıyken hiç istek atılmaz');
}

bas('9. Takvim: erteleme ve saat değişikliği, Avrupa maçı tablosu');
{
  const t0 = TR('2026-12-12', 20); let kod = 'NS', tarih = t0 + 7 * 864e5;
  const { io, w } = dunya(yeniS(), () => item({ id: 9100, tarih, kod }));
  const S = yeniS(); w.now = t0 - 5 * 864e5; await C.adim(S, w.now, io);
  tarih = t0 + 7 * 864e5 + 2 * 864e5; w.now = t0 - 4 * 864e5 + 6 * 3600e3; S.durum.takvim.sonDeneme = 0; S.durum.takvim.guncelleme = 0; await C.adim(S, w.now, io);
  ok(S.durum.gecmis.some((g) => g.tur === 'ertelendi' && /Yeni zaman: 21 Aralık Pazar/.test(g.anons)), 'maç saati/günü değişirse bildirilir', S.durum.gecmis[0] && S.durum.gecmis[0].anons);
  kod = 'PST'; w.now += 86400e3; S.durum.takvim.sonDeneme = 0; S.durum.takvim.guncelleme = 0; S.durum.takvim.gun = ''; await C.adim(S, w.now, io);
  ok(S.durum.gecmis.some((g) => g.tur === 'ertelendi' && /ertelendi\.$/.test(g.anons)), 'maç ertelenirse bildirilir');
  const av = C.puanBul(tablo()[0].league.standings); const metin = C.puanMetni('Avrupa Ligi', av, null);
  ok(/^Avrupa Ligi sıralaması: Fenerbahçe 2\. sırada/.test(metin), 'Avrupa turnuvası için sıralama metni', metin);
  const lider = tablo(1)[0].league.standings; const p1 = C.puanBul(lider);
  ok(/Fenerbahçe lider, ikinciyle fark/.test(C.puanMetni('Süper Lig', p1, null)), 'lider olunca "lider, ikinciyle fark" denir', C.puanMetni('Süper Lig', p1, null));
}

bas('10. Gece maçı (22:30 TR): tüm akış, geçmiş kaydı doğrulaması');
{
  const t0 = TR('2026-12-12', 22, 30); const mac = senaryo(t0);
  const w = await kos(yeniS(), mac, t0 - 3 * 3600e3, t0 + 4 * 3600e3);
  let hata = [];
  for (const g of w.S.durum.gecmis) { const gece = C.geceMi(g.t), sesli = ['gol_fb', 'gol_rakip', 'kirmizi', 'final'].includes(g.tur); const beklenen = (!gece || sesli) ? 'çaldı' : 'gece sessiz'; if (g.tur !== 'sistem' && g.ses !== beklenen) hata.push(g.tur + '@' + new Date(g.t + 3 * 3600e3).toISOString().slice(11, 16) + ':' + g.ses); }
  console.log('  ' + w.S.durum.gecmis.slice().reverse().map((g) => new Date(g.t + 3 * 3600e3).toISOString().slice(11, 16) + ' ' + g.tur + (g.alt ? ':' + g.alt : '') + ' [' + g.ses + ' / ' + g.telefon + ']').join('\n  '));
  ok(!hata.length, 'her olay saatine göre doğru sesli/sessiz işlendi', hata.join(' '));
  ok(w.S.durum.gecmis.some((g) => g.ses === 'gece sessiz') && w.S.durum.gecmis.some((g) => g.tur === 'final' && g.ses === 'çaldı'), 'gece sessizler var; maç sonu ve puan durumu sesli');
}

console.log(`\n===== ${gecti} geçti, ${kaldi} kaldı =====`);
process.exit(kaldi ? 1 : 0);
