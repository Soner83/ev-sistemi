// SONER SMART HOME — 3D ev çizici (saf WebGL, dış kütüphane yok).
// Plan şeması: docs/PLAN-SEMA.md. Bir seferde tek kat gösterilir.
// Kamera: tek parmak döndür, iki parmak yakınlaş/kaydır; fare: sol döndür, sağ (veya Shift) kaydır, tekerlek yakınlaş.
// Çizim yalnız bir şey değişince yapılır (pil dostu).

const DUVAR_RENK = '#ece7df', DUVAR_KALIN = 0.1, CAM_RENK = '#9fd3ef';
const ZEMIN_RENK = {
  salon: '#c9a77c', yemek: '#c2a07a', mutfak: '#cdd2d6', yatak: '#b99877', cocuk: '#c9b48c',
  antre: '#bdb3a6', koridor: '#bdb3a6', banyo: '#a9c8d6', balkon: '#98a198', merdiven: '#a68d6d', diger: '#b8b0a4',
};
// [en, yükseklik, derinlik, renk]
const MOBILYA = {
  kanepe: [2.0, 0.8, 0.9, '#5f7183'], koltuk: [0.9, 0.8, 0.9, '#5f7183'], yatak: [1.6, 0.5, 2.0, '#efe9df'],
  masa: [1.6, 0.75, 0.9, '#8b6b4a'], sandalye: [0.45, 0.9, 0.45, '#7a5c3f'], dolap: [1.2, 2.0, 0.6, '#9b7b5b'],
  tv: [1.6, 0.5, 0.4, '#3a3f45'], tezgah: [2.4, 0.9, 0.6, '#d9d5cd'], tezgahk: [1.2, 0.9, 0.6, '#d9d5cd'], buzdolabi: [0.7, 1.8, 0.7, '#e3e7ea'],
  klozet: [0.4, 0.45, 0.65, '#fafafa'], dus: [0.9, 0.08, 0.9, '#cfe3ee'], lavabo: [0.6, 0.85, 0.45, '#fafafa'],
  tekyatak: [0.9, 0.5, 2.0, '#e8eef5'], sehpa: [1.0, 0.4, 0.55, '#7a5c3f'], calisma: [1.1, 0.75, 0.6, '#a58560'],
  hali: [2.0, 0.015, 1.4, '#8d6e8f'], komodin: [0.45, 0.5, 0.4, '#9b7b5b'], portmanto: [1.0, 1.9, 0.4, '#9b7b5b'],
};

export const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const karis = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// --- küçük matris yardımcıları (sütun öncelikli, WebGL düzeni)
export function perspektif(fov, en, y, u) {
  const f = 1 / Math.tan(fov / 2);
  return [f / en, 0, 0, 0, 0, f, 0, 0, 0, 0, (u + y) / (y - u), -1, 0, 0, 2 * u * y / (y - u), 0];
}
export const fark = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const capraz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nokta = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const birim = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export function bakis(goz, hedef) {
  const z = birim(fark(goz, hedef)), x = birim(capraz([0, 1, 0], z)), y = capraz(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -nokta(x, goz), -nokta(y, goz), -nokta(z, goz), 1];
}
export function carp(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

// --- geometri
export function kutu(d, x0, y0, z0, x1, y1, z1, renk) {
  if (x1 - x0 <= 0.001 || y1 - y0 <= 0.001 || z1 - z0 <= 0.001) return;
  const [r, g, b] = renk;
  const Y = [
    [[0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]],
    [[0, 0, 1], [[x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1]]],
    [[0, 0, -1], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]],
    [[1, 0, 0], [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]],
    [[-1, 0, 0], [[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]]],
  ];
  for (const [n, q] of Y) for (const i of [0, 1, 2, 0, 2, 3]) { d.p.push(...q[i]); d.n.push(...n); d.c.push(r, g, b); }
}

/** Bir oda kenarına duvar parçaları (kapı = boşluk, pencere = alt/üst duvar + cam). */
function duvar(d, oda, yon, H) {
  const t = DUVAR_KALIN;
  const yatay = yon === 'kuzey' || yon === 'guney';
  const L = yatay ? oda.en : oda.boy - 2 * t; // doğu/batı köşeleri kuzey/güneye bırakılır (çakışma olmasın)
  const bas = yatay ? 0 : t;
  const parca = (s0, s1, y0, y1, renk) => {
    if (s1 <= s0 || y1 <= y0) return;
    if (yon === 'kuzey') kutu(d, oda.x + s0, y0, oda.z, oda.x + s1, y1, oda.z + t, renk);
    if (yon === 'guney') kutu(d, oda.x + s0, y0, oda.z + oda.boy - t, oda.x + s1, y1, oda.z + oda.boy, renk);
    if (yon === 'bati') kutu(d, oda.x, y0, oda.z + bas + s0, oda.x + t, y1, oda.z + bas + s1, renk);
    if (yon === 'dogu') kutu(d, oda.x + oda.en - t, y0, oda.z + bas + s0, oda.x + oda.en, y1, oda.z + bas + s1, renk);
  };
  const aciklik = [
    ...(oda.kapilar || []).filter(k => k.duvar === yon).map(k => ({ ...k, kapi: true })),
    ...(oda.pencereler || []).filter(p => p.duvar === yon),
  ].map(a => ({ ...a, s0: Math.max(0, a.konum - bas), s1: Math.min(L, a.konum - bas + a.en) }))
    .filter(a => a.s1 > a.s0).sort((a, b) => a.s0 - b.s0);
  const duvarR = hex(DUVAR_RENK), camR = hex(CAM_RENK);
  let s = 0;
  for (const a of aciklik) {
    parca(s, a.s0, 0, H, duvarR);
    if (!a.kapi) {
      const alt = Math.min(a.alt ?? 0.9, H), ust = Math.min((a.alt ?? 0.9) + (a.yukseklik ?? 1.2), H);
      parca(a.s0, a.s1, 0, alt, duvarR);
      parca(a.s0 + 0.02, a.s1 - 0.02, alt, ust, camR);
      parca(a.s0, a.s1, ust, H, duvarR);
    }
    s = Math.max(s, a.s1);
  }
  parca(s, L, 0, H, duvarR);
}

/** Izgara hücresinin oda sırası (-1 = boş). veri: '.' boş, 'a' = odalar[0], 'b' = odalar[1] ... */
export function izgaraOda(iz, cx, cz) {
  if (cx < 0 || cz < 0 || cx >= iz.w || cz >= iz.h) return -1;
  const k = iz.veri.charCodeAt(cz * iz.w + cx);
  return k >= 97 ? k - 97 : -1;
}

const odaRengi = (o, s) => {
  let z = hex(o.renk || ZEMIN_RENK[o.tip] || ZEMIN_RENK.diger);
  if (s.isikli.has(o.id)) z = karis(z, hex('#ffc65a'), 0.4);
  if (s.cevrimdisi.has(o.id)) z = karis(z, hex('#ff5a5a'), 0.3);
  return z;
};

// Otomatik pencere alacak oda tipleri (dış duvarı olan yaşam alanları) ve oda başına pencere sayısı
const PENCERE_SAYI = { salon: 2, yemek: 2, yatak: 1, cocuk: 1, mutfak: 1 };

/**
 * Izgaralı katın kenarları, kapıları ve pencereleri (çizici ve mobilya yerleştirici ortak kullanır).
 * yatay[z][x] → (x,z-1) ile (x,z) arası; dikey[x][z] → (x-1,z) ile (x,z) arası. Değer: 'dis' | 'a-b' | null (boşluk/kapı).
 * Kapı: iki oda arasındaki en uzun düz ortak sınırın ortasına 0,9 m (gerçek yer bilinmiyor).
 * Pencere: kattaki `pencereler` yoksa, odanın en uzun dış duvar parçalarının ortasına (tahmin). pencere[yon][hat][i] = true.
 */
export function izgaraKenarlar(kat) {
  const iz = kat.izgara, s = iz.boyut, w = iz.w, h = iz.h;
  const G = (x, z) => izgaraOda(iz, x, z);
  const anahtar = (a, b) => (a === b ? null : (a < 0 || b < 0) ? 'dis' : Math.min(a, b) + '-' + Math.max(a, b));
  const yatay = [], dikey = [];
  for (let z = 0; z <= h; z++) { yatay[z] = []; for (let x = 0; x < w; x++) yatay[z][x] = anahtar(G(x, z - 1), G(x, z)); }
  for (let x = 0; x <= w; x++) { dikey[x] = []; for (let z = 0; z < h; z++) dikey[x][z] = anahtar(G(x - 1, z), G(x, z)); }
  // iç oda: dış kenarda hangi oda içeride
  const ic = (yon, hat, i) => yon === 'y' ? Math.max(G(i, hat - 1), G(i, hat)) : Math.max(G(hat - 1, i), G(hat, i));
  // düz parçalar (aynı anahtar + dış kenarda aynı iç oda)
  const parcalar = [];
  for (const [yon, dizi] of [['y', yatay], ['d', dikey]]) dizi.forEach((satir, hat) => {
    for (let i = 0; i < satir.length;) {
      const k = satir[i], o = k === 'dis' ? ic(yon, hat, i) : -1; let j = i + 1;
      while (j < satir.length && satir[j] === k && (k !== 'dis' || ic(yon, hat, j) === o)) j++;
      if (k) parcalar.push({ yon, hat, bas: i, uz: j - i, k, oda: o });
      i = j;
    }
  });
  const kapilar = [];
  // 2026-12-09: katta elle verilmiş kapılar varsa ({yon:'y'|'d', hat, bas, uz} hücre) onlar kullanılır, tahmin yapılmaz
  if (Array.isArray(kat.kapilar)) for (const r of kat.kapilar) {
    const dizi = r.yon === 'y' ? yatay : dikey; if (!dizi[r.hat]) continue;
    for (let i = r.bas; i < r.bas + r.uz; i++) if (i in dizi[r.hat]) dizi[r.hat][i] = null;
    kapilar.push(r);
  }
  const enUzun = new Map();
  if (!Array.isArray(kat.kapilar))
  for (const p of parcalar) if (p.k !== 'dis' && (!enUzun.has(p.k) || enUzun.get(p.k).uz < p.uz)) enUzun.set(p.k, p);
  const kapiH = Math.max(1, Math.round(0.9 / s));
  for (const r of enUzun.values()) {
    const g = Math.min(kapiH, r.uz - 2); if (g < 4) continue;
    const b0 = r.bas + Math.floor((r.uz - g) / 2), dizi = r.yon === 'y' ? yatay : dikey;
    for (let i = b0; i < b0 + g; i++) dizi[r.hat][i] = null;
    kapilar.push({ yon: r.yon, hat: r.hat, bas: b0, uz: g });
  }
  const pencere = { y: yatay.map(() => []), d: dikey.map(() => []) };
  const pencereler = [];
  if (Array.isArray(kat.pencereler)) for (const p of kat.pencereler) { // elle verilmiş pencereler
    for (let i = p.bas; i < p.bas + p.uz; i++) if (pencere[p.yon][p.hat]) pencere[p.yon][p.hat][i] = true;
    pencereler.push(p);
  }
  else kat.odalar.forEach((o, oi) => {
    const n = o.pencereSayisi ?? PENCERE_SAYI[o.tip] ?? 0; if (!n) return;
    const adaylar = parcalar.filter(p => p.k === 'dis' && p.oda === oi && p.uz * s >= 1.2).sort((a, b) => b.uz - a.uz);
    const secilen = [];
    for (const p of adaylar) { // aynı yöne bakan iki pencere yerine farklı duvarlar tercih edilir
      if (secilen.length >= n) break;
      if (secilen.some(q => q.yon === p.yon && q.hat === p.hat)) continue;
      secilen.push(p);
    }
    for (const p of secilen) {
      const g = Math.min(Math.round(1.4 / s), p.uz - Math.round(0.4 / s)), b0 = p.bas + Math.floor((p.uz - g) / 2);
      for (let i = b0; i < b0 + g; i++) pencere[p.yon][p.hat][i] = true;
      pencereler.push({ yon: p.yon, hat: p.hat, bas: b0, uz: g, oda: o.id });
    }
  });
  return { yatay, dikey, kapilar, pencere, pencereler };
}

/**
 * Gerçek şekilli kat (robot süpürge haritasından): zemin hücrelerden, duvarlar oda sınırlarından.
 */
function izgaraZeminDuvar(d, kat, { duvarH, isikliOdalar }) {
  const iz = kat.izgara, s = iz.boyut, w = iz.w, h = iz.h, t = DUVAR_KALIN;
  const G = (x, z) => izgaraOda(iz, x, z);
  const renkler = kat.odalar.map(o => odaRengi(o, isikliOdalar));
  // zemin: satır satır aynı odanın ardışık hücreleri tek kutu
  for (let z = 0; z < h; z++) for (let x = 0; x < w;) {
    const v = G(x, z); let x2 = x + 1;
    while (x2 < w && G(x2, z) === v) x2++;
    if (v >= 0) kutu(d, x * s, -0.01, z * s, x2 * s, 0.03, (z + 1) * s, renkler[v]);
    x = x2;
  }
  const { yatay, dikey, pencere } = izgaraKenarlar(kat);
  // duvarlar: ardışık duvar kenarları tek kutu (köşeler kapansın diye uçlar t/2 uzatılır).
  // Pencere hücreleri: alçak duvar + cam + üst duvar.
  const duvarR = hex(DUVAR_RENK), camR = hex(CAM_RENK);
  const alt = Math.min(0.9, duvarH * 0.45), ust = Math.min(2.1, duvarH);
  const ciz = (yon, dizi, uzunluk) => dizi.forEach((sira, hat) => {
    const pk = pencere[yon][hat] || [];
    const kutuYap = (i, j, y0, y1, renk, ince) => {
      const e = ince ? t / 4 : t / 2, u = ince ? 0 : t / 2;
      if (yon === 'y') kutu(d, i * s - u, y0, hat * s - e, j * s + u, y1, hat * s + e, renk);
      else kutu(d, hat * s - e, y0, i * s - u, hat * s + e, y1, j * s + u, renk);
    };
    for (let i = 0; i < uzunluk;) {
      if (!sira[i]) { i++; continue; }
      const p = !!pk[i]; let j = i;
      while (j < uzunluk && sira[j] && !!pk[j] === p) j++;
      if (!p) kutuYap(i, j, 0, duvarH, duvarR);
      else { kutuYap(i, j, 0, alt, duvarR); kutuYap(i, j, alt, ust, camR, true); if (ust < duvarH) kutuYap(i, j, ust, duvarH, duvarR); }
      i = j;
    }
  });
  ciz('y', yatay, w); ciz('d', dikey, h);
}

export function katGeometri(kat, { duvarH, isikliOdalar }) {
  const d = { p: [], n: [], c: [] };
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const o of kat.odalar) {
    minX = Math.min(minX, o.x); minZ = Math.min(minZ, o.z); maxX = Math.max(maxX, o.x + o.en); maxZ = Math.max(maxZ, o.z + o.boy);
  }
  kutu(d, minX - 0.5, -0.14, minZ - 0.5, maxX + 0.5, -0.01, maxZ + 0.5, hex('#1a2430'));
  if (kat.izgara) izgaraZeminDuvar(d, kat, { duvarH, isikliOdalar });
  for (const o of kat.odalar) {
    if (!kat.izgara) {
    kutu(d, o.x, -0.01, o.z, o.x + o.en, 0.03, o.z + o.boy, odaRengi(o, isikliOdalar));
    const H = o.tip === 'balkon' ? Math.min(1.0, duvarH) : duvarH;
    for (const yon of ['kuzey', 'guney', 'bati', 'dogu']) duvar(d, o, yon, H);
    }
    if (o.tip === 'merdiven') { // basamaklar uzun kenar boyunca
      const n = 12, boyuna = o.boy >= o.en, uz = (boyuna ? o.boy : o.en) - 0.4;
      for (let i = 0; i < n; i++) {
        const y1 = Math.min(0.03 + (i + 1) * (2.9 / n), duvarH - 0.05), s0 = 0.2 + i * uz / n, s1 = s0 + uz / n;
        if (boyuna) kutu(d, o.x + 0.25, 0.03, o.z + o.boy - s1, o.x + o.en * 0.55, y1, o.z + o.boy - s0, hex('#8f7556'));
        else kutu(d, o.x + s0, 0.03, o.z + 0.25, o.x + s1, y1, o.z + o.boy * 0.55, hex('#8f7556'));
      }
    }
    for (const m of o.mobilya || []) {
      const t = MOBILYA[m.tip]; if (!t) continue;
      let [w, h, dd, renk] = t;
      if (((m.aci || 0) / 90) % 2 === 1) [w, dd] = [dd, w];
      h = Math.min(h, duvarH - 0.05);
      const r = hex(renk);
      if (m.tip === 'tv') { // sehpa + ekran
        kutu(d, m.x - w / 2, 0.03, m.z - dd / 2, m.x + w / 2, 0.5, m.z + dd / 2, r);
        const ekranD = 0.06, ew = Math.min(w, 1.3);
        if (((m.aci || 0) / 90) % 2 === 1) kutu(d, m.x - ekranD / 2, 0.5, m.z - ew / 2, m.x + ekranD / 2, Math.min(1.25, duvarH), m.z + ew / 2, hex('#101418'));
        else kutu(d, m.x - ew / 2, 0.5, m.z - ekranD / 2, m.x + ew / 2, Math.min(1.25, duvarH), m.z + ekranD / 2, hex('#101418'));
        continue;
      }
      kutu(d, m.x - w / 2, 0.03, m.z - dd / 2, m.x + w / 2, 0.03 + h, m.z + dd / 2, r);
      if (m.tip === 'yatak' || m.tip === 'tekyatak') { // yastık
        const yz = ((m.aci || 0) / 90) % 2 === 1, ters = (m.aci || 0) >= 180; // 180/270: yastık karşı uçta
        if (yz) { const x0 = ters ? m.x + w / 2 - 0.45 : m.x - w / 2 + 0.1; kutu(d, x0, 0.03 + h, m.z - dd / 2 + 0.15, x0 + 0.35, 0.03 + h + 0.12, m.z + dd / 2 - 0.15, hex('#ffffff')); }
        else { const z0 = ters ? m.z + dd / 2 - 0.45 : m.z - dd / 2 + 0.1; kutu(d, m.x - w / 2 + 0.15, 0.03 + h, z0, m.x + w / 2 - 0.15, 0.03 + h + 0.12, z0 + 0.35, hex('#ffffff')); }
      }
    }
  }
  return { d, sinir: { minX, minZ, maxX, maxZ } };
}

