/* FENERBAHÇE LIVE çekirdeği — saf mantık.
   Aynı dosya hem Node-RED function düğümlerine gömülür (build-flow.mjs) hem de testlerde doğrudan yüklenir.
   Dış bağımlılık yok; ağ/dosya/saat işleri `io` nesnesi ile dışarıdan verilir (sahte verilerle test edilebilir).
   Veri kaynağı: API-Football (v3). Başka servise geçmek için yalnız normalize() ve apiCagir() değişir. */

const FB_ID = 611; // API-Football takım kimliği (gerçek anahtarla ilk çağrıda doğrulanacak)
const LIGLER = { 203: 'Süper Lig', 206: 'Türkiye Kupası', 2: 'Şampiyonlar Ligi', 3: 'Avrupa Ligi', 848: 'Konferans Ligi' };
const PUANLI_LIGLER = [203, 2, 3, 848]; // sıralaması anons edilecek turnuvalar
const TURLER = [
  ['hatirlatma', 'Maçtan 15 dk önce hatırlatma'], ['basladi', 'Maç başladı'], ['gol_fb', 'Fenerbahçe golü'],
  ['gol_rakip', 'Rakip golü'], ['gol_iptal', 'Gol iptali (VAR)'], ['sari', 'Sarı kart'], ['kirmizi', 'Kırmızı kart'],
  ['devre_arasi', 'Devre arası'], ['ikinci_yari', 'İkinci yarı başladı'], ['final', 'Maç sonu + puan durumu'],
  ['ertelendi', 'Erteleme / iptal / saat değişikliği'],
];
const GECE_SESLI = ['gol_fb', 'gol_rakip', 'kirmizi', 'final']; // 23:00–08:00 arası yalnız bunlar sesli
const GECE_BAS = 23, GECE_BIT = 8;
const NS = ['NS', 'TBD'], BITIS = ['FT', 'AET', 'PEN'], IPTAL = ['PST', 'CANC', 'ABD', 'AWD', 'WO'];
const REZERV = 8; // maç sonu işleri (final+tablo+takvim) ve beklenmedik tekrarlar için ayrılan günlük istek
const ADLAR = {
  'Fenerbahce': 'Fenerbahçe', 'Besiktas': 'Beşiktaş', 'Basaksehir': 'Başakşehir', 'Istanbul Basaksehir': 'Başakşehir',
  'Kasimpasa': 'Kasımpaşa', 'Goztepe': 'Göztepe', 'Eyupspor': 'Eyüpspor', 'Genclerbirligi': 'Gençlerbirliği',
  'Caykur Rizespor': 'Çaykur Rizespor', 'Rizespor': 'Rizespor', 'Gaziantep FK': 'Gaziantep FK', 'Adana Demirspor': 'Adana Demirspor',
  'Fatih Karagumruk': 'Fatih Karagümrük', 'Karagumruk': 'Karagümrük', 'Umraniyespor': 'Ümraniyespor', 'Istanbulspor': 'İstanbulspor',
  'Bodrumspor': 'Bodrumspor', 'Kocaelispor': 'Kocaelispor', 'Samsunspor': 'Samsunspor', 'Kayserispor': 'Kayserispor',
  'Konyaspor': 'Konyaspor', 'Antalyaspor': 'Antalyaspor', 'Alanyaspor': 'Alanyaspor', 'Sivasspor': 'Sivasspor', 'Hatayspor': 'Hatayspor',
};
const trAd = (ad) => ADLAR[ad] || ad;

// ---- saat yardımcıları (Türkiye UTC+3, yaz saati yok) ----
const trSaat = (ms) => new Date(ms + 3 * 3600e3).getUTCHours();
const trGun = (ms) => new Date(ms + 3 * 3600e3).toISOString().slice(0, 10);
const utcGun = (ms) => new Date(ms).toISOString().slice(0, 10); // API-Football günlük sayacı UTC 00:00'da sıfırlanır
const geceMi = (ms) => { const h = trSaat(ms); return h >= GECE_BAS || h < GECE_BIT; };
function trTarih(ms) {
  const d = new Date(ms + 3 * 3600e3);
  const ay = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][d.getUTCMonth()];
  const gun = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'][d.getUTCDay()];
  return d.getUTCDate() + ' ' + ay + ' ' + gun + ', saat ' + String(d.getUTCHours()).padStart(2, '0') + '.' + String(d.getUTCMinutes()).padStart(2, '0');
}

// ---- ayar ----
function varsayilanAyar() {
  const turler = {};
  for (const [k] of TURLER) turler[k] = { ses: true, telefon: true };
  return { aktif: true, ses: true, telefon: true, turler, limit: 100 };
}
function ayarBirlestir(a) {
  const v = varsayilanAyar();
  a = a || {};
  for (const k of ['aktif', 'ses', 'telefon']) if (typeof a[k] === 'boolean') v[k] = a[k];
  if (Number.isFinite(a.limit) && a.limit >= 10 && a.limit <= 100000) v.limit = Math.round(a.limit);
  for (const [k] of TURLER) if (a.turler && a.turler[k]) {
    if (typeof a.turler[k].ses === 'boolean') v.turler[k].ses = a.turler[k].ses;
    if (typeof a.turler[k].telefon === 'boolean') v.turler[k].telefon = a.turler[k].telefon;
  }
  return v;
}
function bosDurum() {
  return { takvim: { gelecek: [], gecmis: [], guncelleme: 0, gun: '', kontrol2: null }, maclar: {}, hatirlatildi: {}, iptalBildirildi: {}, tarihler: {},
    butce: null, tablo: null, canli: null, gecmis: [], ag: { hata: 0, beklemeBitis: 0, son: 'ok', sonHata: '' }, hata: '', sonSorgu: 0, sonTik: 0, limitBildirildi: false };
}

// ---- API-Football → ortak biçim (kaynak değişirse yalnız burası değişir) ----
function normalize(item) {
  const f = item.fixture || {}, t = item.teams || {}, g = item.goals || {}, l = item.league || {}, s = f.status || {};
  const fbEv = !!(t.home && t.home.id === FB_ID);
  const rk = (fbEv ? t.away : t.home) || {};
  const evS = g.home == null ? 0 : g.home, dpS = g.away == null ? 0 : g.away;
  return {
    id: f.id, tarih: Date.parse(f.date) || 0, kod: s.short || 'NS', dk: s.elapsed == null ? null : s.elapsed,
    lig: { id: l.id, ad: LIGLER[l.id] || l.name || '', sezon: l.season, tur: l.round || '' },
    rakip: { id: rk.id, ad: trAd(rk.name || 'Rakip') }, fbEv,
    skor: { fb: fbEv ? evS : dpS, rakip: fbEv ? dpS : evS },
    olaylar: (item.events || []).map((e) => ({ tip: e.type || '', detay: e.detail || '', takim: e.team && e.team.id, oyuncu: (e.player && e.player.name) || '', dk: (e.time && e.time.elapsed) || 0, ekstra: (e.time && e.time.extra) || 0 })),
  };
}
const kisaMac = (m) => ({ id: m.id, tarih: m.tarih, kod: m.kod, lig: m.lig, rakip: m.rakip, fbEv: m.fbEv, skor: m.skor });
function olayAnahtar(m, e) {
  // Kartta dakika anahtara girmez (API dakikayı düzeltebilir → mükerrer anons olmasın); oyuncu adı yoksa dakika eklenir.
  const temel = [m.id, e.tip, e.detay, e.takim, e.oyuncu];
  if (e.tip !== 'Card' || !e.oyuncu) temel.push(e.dk, e.ekstra);
  return temel.join('|');
}

// ---- metinler ----
function bol(metin, n) { // cümle sınırından bölerek parçalar (anons ≤ n harf)
  const out = []; let cur = '';
  for (const c of String(metin).split(/(?<=[.!?])\s+/)) {
    if ((cur + ' ' + c).trim().length > n && cur) { out.push(cur.trim()); cur = c; } else cur = (cur + ' ' + c).trim();
  }
  if (cur) out.push(cur.trim());
  return out.flatMap((p) => { const r = []; while (p.length > n) { r.push(p.slice(0, n)); p = p.slice(n); } r.push(p); return r; });
}
function olusturOlay(tur, m, run, ek) {
  ek = ek || {};
  const a = run.fb, b = run.rakip, r = m.rakip.ad;
  const sk = 'Fenerbahçe ' + a + ', ' + r + ' ' + b;
  const dkS = ek.dk ? (ek.dk + (ek.ekstra ? '+' + ek.ekstra : '') + '. dakika') : '';
  let anons = '', tel = '';
  switch (tur) {
    case 'hatirlatma': anons = 'Fenerbahçe, ' + r + ' maçına 15 dakika kaldı.'; tel = '⏰ Fenerbahçe – ' + r + ' maçına 15 dakika kaldı\n' + m.lig.ad + (m.lig.tur ? ' · ' + m.lig.tur : ''); break;
    case 'basladi': anons = 'Maç başladı. Fenerbahçe, ' + r + '.'; tel = '🟢 Maç başladı: Fenerbahçe – ' + r; break;
    case 'gol_fb': anons = 'Goooool! Goooool! Fenerbahçe! ' + sk + '.'; tel = '⚽ GOOOL! Fenerbahçe\nFenerbahçe ' + a + ' – ' + b + ' ' + r + (ek.oyuncu ? '\n' + ek.oyuncu + (dkS ? ' · ' + dkS : '') : ''); break;
    case 'gol_rakip': anons = r + ' gol attı. Skor: ' + sk + '.'; tel = '🔴 Rakip gol: ' + r + '\nFenerbahçe ' + a + ' – ' + b + ' ' + r + (ek.oyuncu ? '\n' + ek.oyuncu + (dkS ? ' · ' + dkS : '') : ''); break;
    case 'gol_iptal': anons = 'Gol iptal edildi. Skor: ' + sk + '.'; tel = '🚫 Gol iptal (VAR)\nFenerbahçe ' + a + ' – ' + b + ' ' + r; break;
    case 'sari': { const tk = ek.taraf === 'fb' ? 'Fenerbahçe' : r; anons = 'Sarı kart, ' + tk + (ek.dk ? '. ' + dkS + '.' : '.'); tel = '🟨 Sarı kart · ' + tk + (ek.oyuncu ? '\n' + ek.oyuncu : '') + (dkS ? ' · ' + dkS : ''); break; }
    case 'kirmizi': { const tk = ek.taraf === 'fb' ? 'Fenerbahçe' : r; anons = 'Kırmızı kart! ' + tk + (ek.dk ? '. ' + dkS + '.' : '.'); tel = '🟥 KIRMIZI KART · ' + tk + (ek.oyuncu ? '\n' + ek.oyuncu : '') + (dkS ? ' · ' + dkS : ''); break; }
    case 'devre_arasi': anons = 'Devre arası. ' + sk + '.'; tel = '⏸ Devre arası\nFenerbahçe ' + a + ' – ' + b + ' ' + r; break;
    case 'ikinci_yari': anons = 'İkinci yarı başladı. Skor: ' + sk + '.'; tel = '▶️ İkinci yarı başladı\nFenerbahçe ' + a + ' – ' + b + ' ' + r; break;
    case 'final': { const so = a > b ? 'Fenerbahçe kazandı.' : a < b ? 'Fenerbahçe kaybetti.' : 'Maç berabere bitti.'; anons = 'Maç bitti. ' + sk + '. ' + so; tel = '🏁 Maç bitti\nFenerbahçe ' + a + ' – ' + b + ' ' + r + '\n' + so; break; }
    case 'ertelendi': anons = ek.metin || (r + ' maçı ertelendi.'); tel = '⚠️ ' + anons; break;
    case 'ozet': anons = 'Bağlantı sonrası özet. Skor: ' + sk + '.'; tel = '🔄 Bağlantı sonrası özet\nFenerbahçe ' + a + ' – ' + b + ' ' + r + (ek.say ? '\n(' + ek.say + ' gelişme)' : ''); break;
    case 'sistem': anons = ek.metin || ''; tel = '⚙️ ' + (ek.metin || ''); break;
    default: anons = ek.metin || ''; tel = ek.metin || '';
  }
  return { tur, fixtureId: m.id, skor: { fb: a, rakip: b }, anons, telefon: tel, alt: ek.alt || undefined };
}

// ---- iki ölçüm arasındaki farktan olay çıkar (skora dayalı → mükerrer yok) ----
function yeniDurum(m) {
  return { id: m.id, kod: m.kod, dk: m.dk, skor: { fb: m.skor.fb, rakip: m.skor.rakip },
    gorulen: m.olaylar.filter((e) => e.tip === 'Card' || e.tip === 'Goal').map((e) => olayAnahtar(m, e)), bitti: false };
}
function golOyuncu(m, taraf, gorulen) {
  const takimId = taraf === 'fb' ? FB_ID : m.rakip.id;
  const adaylar = m.olaylar.filter((e) => e.tip === 'Goal' && e.detay !== 'Missed Penalty' && !gorulen.has(olayAnahtar(m, e)) &&
    ((e.takim === takimId && e.detay !== 'Own Goal') || (e.takim !== takimId && e.detay === 'Own Goal')));
  if (!adaylar.length) return null;
  const e = adaylar[adaylar.length - 1]; gorulen.add(olayAnahtar(m, e)); return e;
}
function farkla(st, m) {
  const o = [];
  if (!st) {
    st = yeniDurum(m); // ilk görülüşte sessiz taban (yeniden başlatma sonrası eski olaylar okunmaz)
    if (m.kod === '1H' && (m.dk || 0) <= 3) o.push(olusturOlay('basladi', m, m.skor));
    return { st, olaylar: o };
  }
  const gorulen = new Set(st.gorulen), once = st.kod, simdi = m.kod, run = { fb: st.skor.fb, rakip: st.skor.rakip };
  if (NS.includes(once) && !NS.includes(simdi) && !IPTAL.includes(simdi)) o.push(olusturOlay('basladi', m, run));
  else if (once === 'HT' && simdi === '2H') o.push(olusturOlay('ikinci_yari', m, run));
  for (const taraf of ['fb', 'rakip']) {
    const eski = st.skor[taraf], yeni = m.skor[taraf];
    if (yeni > eski) for (let i = eski; i < yeni; i++) {
      run[taraf]++; const e = golOyuncu(m, taraf, gorulen);
      o.push(olusturOlay(taraf === 'fb' ? 'gol_fb' : 'gol_rakip', m, run, e ? { oyuncu: e.oyuncu, dk: e.dk, ekstra: e.ekstra } : {}));
    } else if (yeni < eski) { run[taraf] = yeni; o.push(olusturOlay('gol_iptal', m, run)); }
  }
  for (const e of m.olaylar) if (e.tip === 'Card') {
    const k = olayAnahtar(m, e);
    if (gorulen.has(k)) continue;
    gorulen.add(k);
    o.push(olusturOlay(/red|second yellow/i.test(e.detay) ? 'kirmizi' : 'sari', m, run, { taraf: e.takim === FB_ID ? 'fb' : 'rakip', dk: e.dk, ekstra: e.ekstra, oyuncu: e.oyuncu }));
  }
  if (once !== 'HT' && simdi === 'HT') o.push(olusturOlay('devre_arasi', m, run));
  if (BITIS.includes(simdi) && !st.bitti) { o.push(olusturOlay('final', m, run)); st.bitti = true; }
  if (IPTAL.includes(simdi) && !st.bitti) { o.push(olusturOlay('ertelendi', m, run, { metin: m.rakip.ad + ' maçı ' + (simdi === 'PST' ? 'ertelendi.' : 'iptal edildi.') })); st.bitti = true; }
  st.kod = simdi; st.dk = m.dk; st.skor = { fb: m.skor.fb, rakip: m.skor.rakip }; st.gorulen = Array.from(gorulen).slice(-200);
  return { st, olaylar: o };
}

// ---- puan durumu ----
function puanBul(tablo) {
  for (const grup of tablo || []) {
    const i = grup.findIndex((r) => r.team && r.team.id === FB_ID);
    if (i >= 0) return { fb: grup[i], lider: grup[0], ikinci: grup[1], grup };
  }
  return null;
}
function puanMetni(ligAd, p, sonraki) {
  const r = p.fb, a = r.all || {};
  let c = ligAd + ' sıralaması: Fenerbahçe ' + r.rank + '. sırada, ' + r.points + ' puan. ' + a.played + ' maçta ' + a.win + ' galibiyet, ' + a.draw + ' beraberlik, ' + a.lose + ' mağlubiyet.';
  c += r.rank === 1 ? ' Fenerbahçe lider' + (p.ikinci ? ', ikinciyle fark ' + (r.points - p.ikinci.points) + ' puan.' : '.')
    : ' Lider ' + trAd(p.lider.team.name) + ', aradaki fark ' + (p.lider.points - r.points) + ' puan.';
  if (sonraki) c += ' Sonraki maç: ' + sonraki.rakip.ad + ', ' + trTarih(sonraki.tarih) + '.';
  return c;
}
function tabloOzeti(ligId, ligAd, tablo) {
  const p = puanBul(tablo); if (!p) return null;
  const sat = (r) => ({ sira: r.rank, ad: trAd(r.team.name), o: (r.all || {}).played, g: (r.all || {}).win, b: (r.all || {}).draw, m: (r.all || {}).lose, puan: r.points, fb: r.team.id === FB_ID });
  const i = p.grup.findIndex((r) => r.team.id === FB_ID);
  const bas = Math.max(0, Math.min(i - 2, p.grup.length - 5));
  return { ligId, ligAd, fb: sat(p.fb), lider: sat(p.lider), fark: p.lider.points - p.fb.points, satirlar: p.grup.slice(bas, bas + 5).map(sat) };
}

// ---- günlük API bütçesi ----
function butceYenile(b, simdi, limit) {
  const g = utcGun(simdi);
  if (!b || b.gun !== g) return { gun: g, kullanilan: 0, limit: limit || 100, sunucuKalan: null, log: [], dun: b ? b.kullanilan : 0, aralik: null };
  if (limit) b.limit = limit;
  return b;
}
function butceKalan(b) { let k = b.limit - b.kullanilan; if (b.sunucuKalan != null) k = Math.min(k, b.sunucuKalan); return Math.max(0, k); }
function butceKaydet(b, simdi, ad, bas) {
  b.kullanilan++;
  if (bas) { // API-Football yanıt başlığı günlük kalanı verir; sayaç bununla düzeltilir (başlık adı gerçek anahtarla doğrulanacak)
    const kal = parseInt(bas['x-ratelimit-requests-remaining'], 10), lim = parseInt(bas['x-ratelimit-requests-limit'], 10);
    if (!isNaN(kal)) { b.sunucuKalan = kal; if (!isNaN(lim)) { b.limit = Math.min(b.limit, lim); } b.kullanilan = Math.max(b.kullanilan, b.limit - kal); }
  }
  b.log.push({ t: simdi, ad }); b.log = b.log.slice(-30);
}
// Kalan istek sayısına ve maçın kalan süresine göre sorgu aralığı (sn). null = hiç sorgulama.
function sorguAraligi(kod, dk, kalan, simdi, tarih) {
  if (kalan <= 1) return null;
  if (kod === 'HT') return 300;
  if (NS.includes(kod)) return (simdi - tarih) < 15 * 60e3 ? 60 : 300;
  let kalanDk;
  if (kod === '1H') kalanDk = Math.max(3, 45 - (dk || 0) + 3) + 15 + 50;
  else if (kod === '2H') kalanDk = Math.max(3, 90 - (dk || 0) + 5);
  else kalanDk = 35; // uzatma / penaltı
  const kullan = kalan - REZERV - (kod === '1H' ? 3 : 0); // devre arası ~3 sorgu
  if (kullan <= 0) return 300;
  return Math.max(60, Math.min(300, Math.ceil(kalanDk * 60 / kullan)));
}

// ---- dağıtım: ses + telefon (gece kuralı, ayarlar, geçmiş) ----
async function anonsGonder(io, metin) {
  let sonuc = { ok: true };
  for (const parca of bol(metin, 170)) {
    sonuc = { ok: false, hata: 'bilinmiyor' };
    for (let d = 0; d < 6; d++) {
      sonuc = await io.anons(parca);
      if (sonuc.ok) break;
      if (sonuc.kod === 429) await io.bekle(4000); // önceki anons sürüyor
      else if (d >= 1) break;
      else await io.bekle(1500);
    }
    if (!sonuc.ok) return sonuc;
  }
  return sonuc;
}
async function dagit(S, o, simdi, io) {
  const a = S.ayar, sistem = o.tur === 'sistem';
  const t = a.turler[o.tur] || { ses: true, telefon: true };
  const gece = geceMi(simdi), gecedeSesli = GECE_SESLI.includes(o.tur);
  const g = { t: simdi, tur: o.tur, alt: o.alt, metin: o.telefon, anons: o.anons, ses: '', telefon: '' };
  const sesli = async () => {
    if (sistem || !a.aktif || !a.ses || !t.ses) return 'kapalı';
    if (gece && !gecedeSesli) return 'gece sessiz';
    const r = await anonsGonder(io, o.anons); return r.ok ? 'çaldı' : 'HATA: ' + String(r.hata || '').slice(0, 60);
  };
  const tel = async () => {
    if (!a.aktif || !a.telefon || !t.telefon) return 'kapalı';
    if (!S.kimlik.telegramToken || !S.kimlik.chatId) return 'Telegram bağlı değil';
    const r = await io.telegram(o.telefon, sistem || (gece && !gecedeSesli)); // gece sesli olmayanlar telefonda da sessiz bildirim
    return r.ok ? (sistem || (gece && !gecedeSesli) ? 'gitti (sessiz)' : 'gitti') : 'HATA: ' + String(r.hata || '').slice(0, 60);
  };
  [g.telefon, g.ses] = await Promise.all([tel(), sesli()]);
  S.durum.gecmis.unshift(g); S.durum.gecmis = S.durum.gecmis.slice(0, 100);
  return g;
}
async function yayinla(S, liste, simdi, io) {
  if (!liste.length) return;
  io.kaydet(S); // ÖNCE durum kaydedilir: çökse bile aynı olay ikinci kez anons edilmez
  for (const o of liste) await dagit(S, o, simdi, io);
  io.kaydet(S);
}

// ---- API çağrısı (hata/ağ yönetimi + bütçe) ----
async function apiCagir(S, simdi, io, ad, yol, q) {
  const D = S.durum;
  if (D.ag.beklemeBitis > simdi) return { ok: false, atlandi: true };
  if (butceKalan(D.butce) <= 0) return { ok: false, hata: 'günlük limit doldu' };
  const r = await io.api(yol, q);
  if (r.agHatasi) { // internet/DNS/zaman aşımı: sayaç artmaz, üstel bekleme
    D.ag.hata++; D.ag.son = 'kesik'; D.ag.sonHata = String(r.hata || '').slice(0, 80);
    D.ag.beklemeBitis = simdi + Math.min(30 * Math.pow(2, D.ag.hata - 1), 300) * 1000;
    return { ok: false, hata: D.ag.sonHata };
  }
  butceKaydet(D.butce, simdi, ad, r.basliklar);
  if (r.kod >= 500 || r.kod === 429) { D.ag.hata++; D.ag.son = 'hata'; D.ag.sonHata = 'HTTP ' + r.kod; D.ag.beklemeBitis = simdi + Math.min(30 * Math.pow(2, D.ag.hata - 1), 300) * 1000; return { ok: false, hata: D.ag.sonHata }; }
  const e = r.govde && r.govde.errors, hataVar = Array.isArray(e) ? e.length : (e && Object.keys(e).length);
  if (hataVar || r.kod >= 400 || !r.govde) {
    const m = e && !Array.isArray(e) ? Object.values(e).join(' ') : (Array.isArray(e) ? e.join(' ') : 'HTTP ' + r.kod);
    D.hata = 'API: ' + String(m).slice(0, 140); // örn. plan kısıtı / anahtar hatası → yönetim ekranında görünür
    D.ag.son = 'hata'; D.ag.sonHata = D.hata; return { ok: false, hata: D.hata };
  }
  D.ag.hata = 0; D.ag.son = 'ok'; D.hata = '';
  return { ok: true, response: r.govde.response || [] };
}

// ---- ana adım (her 20 sn'de bir çağrılır) ----
function aktifMac(D, simdi) {
  return D.takvim.gelecek.find((x) => !(D.maclar[x.id] && D.maclar[x.id].bitti) && !IPTAL.includes(x.kod) && simdi >= x.tarih - 60e3 && simdi <= x.tarih + 4 * 3600e3) || null;
}
async function takvimYenile(S, simdi, io, tam) {
  const D = S.durum, T = D.takvim; T.sonDeneme = simdi;
  const r1 = await apiCagir(S, simdi, io, 'takvim: gelecek', 'fixtures', { team: FB_ID, next: 10 });
  if (!r1.ok) return false;
  const yeni = r1.response.map(normalize).map(kisaMac).sort((a, b) => a.tarih - b.tarih);
  const olaylar = [];
  for (const x of yeni) { // saat değişikliği / erteleme
    const eskiT = D.tarihler[x.id];
    if (IPTAL.includes(x.kod) && !D.iptalBildirildi[x.id]) { D.iptalBildirildi[x.id] = true; olaylar.push(olusturOlay('ertelendi', x, { fb: 0, rakip: 0 }, { metin: x.rakip.ad + ' maçı ' + (x.kod === 'PST' ? 'ertelendi.' : 'iptal edildi.') })); }
    else if (eskiT && Math.abs(eskiT - x.tarih) > 30 * 60e3 && !IPTAL.includes(x.kod)) olaylar.push(olusturOlay('ertelendi', x, { fb: 0, rakip: 0 }, { metin: x.rakip.ad + ' maçının zamanı değişti. Yeni zaman: ' + trTarih(x.tarih) + '.' }));
    D.tarihler[x.id] = x.tarih;
  }
  T.gelecek = yeni.filter((x) => !(D.maclar[x.id] && D.maclar[x.id].bitti));
  T.gun = trGun(simdi); T.guncelleme = simdi;
  if (tam) {
    const r2 = await apiCagir(S, simdi, io, 'takvim: geçmiş', 'fixtures', { team: FB_ID, last: 5 });
    if (r2.ok) T.gecmis = r2.response.map(normalize).map(kisaMac).sort((a, b) => b.tarih - a.tarih);
    const ref = yeni.find((x) => PUANLI_LIGLER.includes(x.lig.id)) || (T.gecmis || []).find((x) => PUANLI_LIGLER.includes(x.lig.id));
    if (ref) await tabloYenile(S, simdi, io, ref.lig);
  }
  await yayinla(S, olaylar, simdi, io);
  io.kaydet(S);
  return true;
}
async function tabloYenile(S, simdi, io, lig) {
  const r = await apiCagir(S, simdi, io, 'puan durumu', 'standings', { league: lig.id, season: lig.sezon });
  if (!r.ok || !r.response[0]) return null;
  const tablo = r.response[0].league && r.response[0].league.standings;
  S.durum.tablo = tabloOzeti(lig.id, lig.ad || LIGLER[lig.id], tablo);
  S.durum.tabloHam = tablo ? { lig: lig.id, ad: lig.ad, grup: tablo } : null;
  return S.durum.tabloHam;
}
async function macSonu(S, m, simdi, io) {
  const D = S.durum;
  D.takvim.gelecek = D.takvim.gelecek.filter((x) => x.id !== m.id);
  let tablo = null;
  if (PUANLI_LIGLER.includes(m.lig.id)) tablo = await tabloYenile(S, simdi, io, m.lig);
  const rg = await apiCagir(S, simdi, io, 'takvim: geçmiş', 'fixtures', { team: FB_ID, last: 5 });
  if (rg.ok) D.takvim.gecmis = rg.response.map(normalize).map(kisaMac).sort((a, b) => b.tarih - a.tarih);
  await takvimYenile(S, simdi, io, false);
  const sonraki = D.takvim.gelecek[0] || null;
  if (tablo) {
    const p = puanBul(tablo.grup);
    if (p) { const metin = puanMetni(m.lig.ad, p, sonraki); await yayinla(S, [{ tur: 'final', alt: 'puan', fixtureId: m.id, skor: m.skor, anons: metin, telefon: '📊 ' + metin.replace(/\. /g, '.\n') }], simdi, io); }
  } else if (sonraki) {
    const metin = 'Sonraki maç: ' + sonraki.rakip.ad + ', ' + trTarih(sonraki.tarih) + '.';
    await yayinla(S, [{ tur: 'final', alt: 'sonraki', fixtureId: m.id, skor: m.skor, anons: metin, telefon: '📅 ' + metin }], simdi, io);
  }
}
async function adim(S, simdi, io) {
  const D = S.durum;
  D.butce = butceYenile(D.butce, simdi, S.ayar.limit);
  D.sonTik = simdi;
  if (!S.ayar.aktif) return 'kapalı';
  if (!S.kimlik.apiKey) { D.hata = 'API anahtarı girilmemiş'; return 'anahtar yok'; }
  // 1) 15 dk önce hatırlatma (saate dayalı, API isteği harcamaz)
  const hat = [];
  for (const x of D.takvim.gelecek) {
    const kalan = x.tarih - simdi;
    if (!D.hatirlatildi[x.id] && kalan <= 15 * 60e3 && kalan > 0 && !IPTAL.includes(x.kod)) {
      D.hatirlatildi[x.id] = true;
      if (kalan >= 3 * 60e3) hat.push(olusturOlay('hatirlatma', x, { fb: 0, rakip: 0 }));
    }
  }
  await yayinla(S, hat, simdi, io);
  // 2) canlı maç
  const akt = aktifMac(D, simdi);
  if (akt) {
    const st0 = D.maclar[akt.id];
    const kal = butceKalan(D.butce);
    const ar = sorguAraligi(st0 ? st0.kod : akt.kod, st0 ? st0.dk : null, kal, simdi, akt.tarih);
    D.butce.aralik = ar;
    if (ar == null) {
      if (!D.limitBildirildi) { D.limitBildirildi = true; await yayinla(S, [olusturOlay('sistem', akt, { fb: 0, rakip: 0 }, { metin: 'Günlük API limiti doldu, canlı takip durdu.' })], simdi, io); }
      return 'limit';
    }
    if (simdi < (D.sonSorgu || 0) + ar * 1000) return 'bekle';
    D.sonSorgu = simdi;
    const r = await apiCagir(S, simdi, io, 'canlı maç', 'fixtures', { id: akt.id });
    if (!r.ok) { io.kaydet(S); return 'api hatası'; }
    if (!r.response[0]) { D.hata = 'Maç verisi boş döndü'; io.kaydet(S); return 'boş'; }
    const m = normalize(r.response[0]);
    const f = farkla(D.maclar[akt.id], m);
    D.maclar[akt.id] = f.st;
    D.canli = { id: m.id, kod: m.kod, dk: m.dk, skor: m.skor, rakip: m.rakip.ad, lig: m.lig.ad, tur: m.lig.tur, fbEv: m.fbEv, tarih: m.tarih, guncelleme: simdi };
    let liste = f.olaylar;
    if (liste.length > 3) { // uzun kopuş sonrası çok olay birikmişse tek özet
      const sonlar = liste.filter((x) => x.tur === 'final' || x.tur === 'ertelendi');
      liste = [olusturOlay('ozet', m, m.skor, { say: f.olaylar.length - sonlar.length })].concat(sonlar);
    }
    await yayinla(S, liste, simdi, io);
    if (f.olaylar.some((x) => x.tur === 'final')) await macSonu(S, m, simdi, io);
    io.kaydet(S);
    return 'sorgu';
  }
  // 3) takvim bakımı (yalnız canlı maç yokken)
  const T = D.takvim, kal = butceKalan(D.butce), gun = trGun(simdi);
  if (simdi - (T.sonDeneme || 0) < 10 * 60e3) return 'bekle';
  if (kal >= 5 && (!T.guncelleme || (T.gun !== gun && trSaat(simdi) >= 6))) { await takvimYenile(S, simdi, io, true); return 'takvim'; }
  const yakin = T.gelecek.find((x) => trGun(x.tarih) === gun && x.tarih - simdi > 0 && x.tarih - simdi <= 2 * 3600e3 && T.kontrol2 !== x.id);
  if (yakin && kal >= 12) { T.kontrol2 = yakin.id; await takvimYenile(S, simdi, io, false); return 'takvim2'; }
  return 'bos';
}

// ---- yönetim ekranı için özet ----
function ozet(S, simdi) {
  const D = S.durum, b = D.butce || butceYenile(null, simdi, S.ayar.limit), kal = butceKalan(b);
  return {
    simdi, gece: geceMi(simdi), aktif: S.ayar.aktif, hata: D.hata, ag: D.ag, sonTik: D.sonTik,
    canli: D.canli && !(D.maclar[D.canli.id] && D.maclar[D.canli.id].bitti && simdi - D.canli.guncelleme > 6 * 3600e3) ? D.canli : null,
    siradaki: D.takvim.gelecek[0] || null,
    tablo: D.tablo, gecmisMaclar: D.takvim.gecmis, gelecekMaclar: D.takvim.gelecek,
    ayar: S.ayar, turler: TURLER,
    api: { kullanilan: b.kullanilan, limit: b.limit, kalan: kal, sunucuKalan: b.sunucuKalan, aralik: b.aralik, rezerv: REZERV, dun: b.dun, gun: b.gun, log: b.log.slice(-8).reverse() },
    gecmis: D.gecmis.slice(0, 40),
    kimlik: { apiKey: !!S.kimlik.apiKey, telegramToken: !!S.kimlik.telegramToken, chatId: !!S.kimlik.chatId },
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { FB_ID, TURLER, GECE_SESLI, REZERV, varsayilanAyar, ayarBirlestir, bosDurum, normalize, farkla, olusturOlay, puanBul, puanMetni, tabloOzeti,
    butceYenile, butceKalan, butceKaydet, sorguAraligi, dagit, anonsGonder, bol, adim, ozet, geceMi, trTarih, trSaat, apiCagir, aktifMac };
}
