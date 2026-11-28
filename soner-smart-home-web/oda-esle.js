// Cihaz → oda yerleşimi.
// Önce plan.cihazlar (elle yerleştirilen, Aşama 6) kullanılır; olmayanlar için ada göre TAHMİN yapılır.
// Tahmin yalnız ilk görünüm içindir; yanlış olanlar Aşama 6'daki düzenleme moduyla düzeltilecek.

import { izgaraOda } from '/ssh/js/ev3d.js';

const TR = 'tr-TR';
// [aranan parçalar, hedef oda id/tipleri (ilk bulunan)] — sıra önemli, ilk eşleşen kural kazanır.
// Gerçek ev (2026-11-26, süpürge haritası): Üst Kat = Oturma, Yemek, Mutfak, Hol; Alt Kat = Yatak, Çocuk, Koridor.
const KURAL = [
  [['ÇOCUK'], ['cocuk']],
  [['SMART LİFE'], ['yatak']],          // tr-TR büyük harf: "Life" → "LİFE"; LAMBADER (Smart Life) yatak odasında
  [['YATAK'], ['yatak']],
  [['YEMEK'], ['yemek']],
  [['MUTFAK', 'M. PENCERE'], ['mutfak']],
  [['OTURMA', 'O. PENCERE', 'LAMBADER', 'TV', 'PERDE', 'VANTİLATÖR', 'VANTİRATOR', 'COSA', 'KOMBİ'], ['oturma', 'salon']],
  [['BANYO'], ['banyo']],
  [['ALT KAT', 'KORİDOR'], ['koridor']],                                   // alt kat koridoru, alt kat süpürgesi
  [['ÜST KAT', 'HOLL', 'KAPI', 'DIŞ', 'MERDİVEN'], ['hol', 'antre']],      // üst kat holü: kapı, merdiven, üst kat kamerası
];

const SIMGE = { isik: '💡', anahtar: '🔘', priz: '🔌', perde: '↕️', kamera: '📷', kontak: '🚪', hareket: '🏃', iklim: '🌡', sensor: '📟', kumanda: '🎛' };

/** Ad için hedef oda id/tip listesi (yoksa null). */
export function odaTahmini(ad) {
  const b = String(ad || '').toLocaleUpperCase(TR);
  for (const [parcalar, hedef] of KURAL) if (parcalar.some(p => b.includes(p))) return hedef;
  return null;
}

/** Odanın içinde n noktayı birbirinden uzak dağıtır (gerçek şekilli odada duvardan uzak hücrelerden seçer). */
function dagit(kat, o, n) {
  const iz = kat && kat.izgara;
  if (!iz) { // dikdörtgen oda: düzenli ızgara
    const sut = Math.max(1, Math.ceil(Math.sqrt(n * o.en / o.boy))), sat = Math.ceil(n / sut);
    const pay = 0.55, aw = (o.en - 2 * pay) / sut, ad = (o.boy - 2 * pay) / Math.max(sat, 1);
    return Array.from({ length: n }, (_, i) => [o.x + pay + aw * (i % sut + 0.5), o.z + pay + ad * (Math.floor(i / sut) + 0.5) - 0.2]);
  }
  const no = kat.odalar.indexOf(o), s = iz.boyut, hucre = [];
  for (let r = 4; r >= 0 && hucre.length < n; r -= 2) { // önce duvardan ~40 cm içerideki hücreler
    hucre.length = 0;
    for (let z = 0; z < iz.h; z++) for (let x = 0; x < iz.w; x++) {
      if (izgaraOda(iz, x, z) !== no) continue;
      let ic = true;
      for (let dz = -r; dz <= r && ic; dz += Math.max(r, 1)) for (let dx = -r; dx <= r; dx += Math.max(r, 1)) if (izgaraOda(iz, x + dx, z + dz) !== no) { ic = false; break; }
      if (ic) hucre.push([(x + 0.5) * s, (z + 0.5) * s]);
    }
  }
  if (!hucre.length) return Array.from({ length: n }, () => o.merkez || [o.x + o.en / 2, o.z + o.boy / 2]);
  // en uzak nokta örneklemesi: merkeze en yakın hücreden başla
  const m = o.merkez || [o.x + o.en / 2, o.z + o.boy / 2], d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const sec = [hucre.reduce((a, b) => (d2(b, m) < d2(a, m) ? b : a))];
  const en = hucre.map(p => d2(p, sec[0]));
  while (sec.length < n) {
    let iyi = 0; for (let i = 1; i < hucre.length; i++) if (en[i] > en[iyi]) iyi = i;
    sec.push(hucre[iyi]);
    for (let i = 0; i < hucre.length; i++) en[i] = Math.min(en[i], d2(hucre[i], hucre[iyi]));
  }
  return sec;
}

/**
 * plan + bağlantı modülünün cihaz listesi → 3D'ye verilecek liste ve yerleşmeyenler.
 * Dönen öğe: {id, oda, x, z, h, tur, acik, cevrimici, ad, simge, yazi, tahmin}
 */
export function yerlesim(plan, cihazlar) {
  const odalar = plan.katlar.flatMap(k => k.odalar.map(o => ({ ...o, kat: k.id })));
  const tipeGore = hedef => { for (const t of hedef || []) { const o = odalar.find(x => x.id === t) || odalar.find(x => x.tip === t); if (o) return o; } return null; };
  const elle = new Map((plan.cihazlar || []).map(c => [c.kanal ? `${c.seri}.k${c.kanal}` : c.seri, c]));
  const odaya = new Map();
  const yerlesmeyen = [];
  const sonuc = [];
  for (const c of cihazlar) {
    const e = elle.get(c.id);
    const temel = {
      id: c.id, seri: c.seri, kanal: c.kanal, tur: c.tur, acik: c.acik, cevrimici: c.cevrimici, ad: c.ad, simge: SIMGE[c.tur] || '•',
      yazi: c.tur === 'iklim' && c.seviye != null ? `${Math.round(c.seviye * 10) / 10}°` : '',
    };
    if (e) { // kayıtlı yerleşim: oda yoksa (kaldırılmış / oda silinmiş) tahmin yapılmaz
      if (e.oda && odalar.some(o => o.id === e.oda)) sonuc.push({ ...temel, oda: e.oda, x: e.x, z: e.z, h: e.h ?? 1.0, tahmin: false });
      else yerlesmeyen.push(c);
      continue;
    }
    const oda = tipeGore(odaTahmini(c.ad));
    if (!oda) { yerlesmeyen.push(c); continue; }
    if (!odaya.has(oda.id)) odaya.set(oda.id, []);
    odaya.get(oda.id).push(temel);
  }
  // Tahmini yerleşenleri odanın içine dağıt (ad sırasıyla, her seferinde aynı yer)
  for (const [odaId, liste] of odaya) {
    const o = odalar.find(x => x.id === odaId);
    const kat = plan.katlar.find(k => k.id === o.kat);
    const asil = kat.odalar.find(x => x.id === odaId);
    liste.sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    const yer = dagit(kat, asil, liste.length);
    liste.forEach((c, i) => sonuc.push({ ...c, oda: odaId, x: Math.round(yer[i][0] * 100) / 100, z: Math.round(yer[i][1] * 100) / 100, h: 1.0, tahmin: true }));
  }
  return { liste: sonuc, yerlesmeyen, odaAdi: id => (odalar.find(o => o.id === id) || {}).ad || '', katOf: id => (odalar.find(o => o.id === id) || {}).kat || null };
}

/**
 * Düzenleme başlarken: o an görünen yerleşimi (tahminler dahil) + daha önce kaldırılanları kayıt listesine çevirir.
 * Böylece kaydedince her şey sabitlenir; yeni eklenen cihazlar yine tahminle gelir.
 */
export function kayitListesi(plan, yer) {
  const m = new Map();
  for (const k of plan.cihazlar || []) m.set(k.kanal ? `${k.seri}.k${k.kanal}` : k.seri, { ...k });
  for (const c of yer.liste) m.set(c.id, { seri: c.seri, kanal: c.kanal || null, oda: c.oda, x: Math.round(c.x * 100) / 100, z: Math.round(c.z * 100) / 100, h: c.h ?? 1.0 });
  return m;
}
