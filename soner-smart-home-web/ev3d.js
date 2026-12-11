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

const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const karis = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// --- küçük matris yardımcıları (sütun öncelikli, WebGL düzeni)
function perspektif(fov, en, y, u) {
  const f = 1 / Math.tan(fov / 2);
  return [f / en, 0, 0, 0, 0, f, 0, 0, 0, 0, (u + y) / (y - u), -1, 0, 0, 2 * u * y / (y - u), 0];
}
const fark = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const capraz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nokta = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const birim = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function bakis(goz, hedef) {
  const z = birim(fark(goz, hedef)), x = birim(capraz([0, 1, 0], z)), y = capraz(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -nokta(x, goz), -nokta(y, goz), -nokta(z, goz), 1];
}
function carp(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

// --- geometri
function kutu(d, x0, y0, z0, x1, y1, z1, renk) {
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

const odaRengi = (o, isikliOdalar) => {
  const z = hex(o.renk || ZEMIN_RENK[o.tip] || ZEMIN_RENK.diger);
  return isikliOdalar.has(o.id) ? karis(z, hex('#ffc65a'), 0.35) : z;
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

function katGeometri(kat, { duvarH, isikliOdalar }) {
  const d = { p: [], n: [], c: [] };
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const o of kat.odalar) {
    minX = Math.min(minX, o.x); minZ = Math.min(minZ, o.z); maxX = Math.max(maxX, o.x + o.en); maxZ = Math.max(maxZ, o.z + o.boy);
  }
  if (!/\/cast\b/.test(location.pathname)) kutu(d, minX - 2, -0.06, minZ - 2, maxX + 2, -0.01, maxZ + 2, hex('#1a2430')); // Cast kartında koyu taban yok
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

const VS = `attribute vec3 p; attribute vec3 n; attribute vec3 c; uniform mat4 m; varying vec3 v;
void main(){ float l = 0.5 + 0.5 * max(dot(n, normalize(vec3(0.35, 1.0, 0.55))), 0.0) + 0.08 * max(dot(n, normalize(vec3(-0.6, 0.2, -0.4))), 0.0);
 v = c * l; gl_Position = m * vec4(p, 1.0); }`;
const FS = `precision mediump float; varying vec3 v; void main(){ gl_FragColor = vec4(v, 1.0); }`;

export class Ev3D {
  /** kap: kapsayıcı div. secenek: {cihazaDokun(id), odayaDokun(odaId)} */
  constructor(kap, plan, secenek = {}) {
    this.kap = kap; this.plan = plan; this.se = secenek;
    this.duvarH = 1.3; this.katId = plan.katlar[0].id;
    this.cihazlar = []; this.isikliOdalar = new Set();
    this.kam = { hedef: [0, 0, 0], uzak: 14, yaw: 0.6, pitch: 0.95 };
    this.anim = null; this._raf = 0;

    kap.classList.add('ev3d');
    this.tuval = document.createElement('canvas');
    this.katman = document.createElement('div'); this.katman.className = 'ev3d-katman';
    kap.append(this.tuval, this.katman);

    const gl = this.tuval.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }) || this.tuval.getContext('experimental-webgl');
    if (!gl) throw new Error('Bu tarayıcı 3D (WebGL) desteklemiyor');
    this.gl = gl;
    const derle = (tur, kod) => { const s = gl.createShader(tur); gl.shaderSource(s, kod); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, derle(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, derle(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    this.pr = pr; this.uM = gl.getUniformLocation(pr, 'm');
    this.aP = gl.getAttribLocation(pr, 'p'); this.aN = gl.getAttribLocation(pr, 'n'); this.aC = gl.getAttribLocation(pr, 'c');
    this.bP = gl.createBuffer(); this.bN = gl.createBuffer(); this.bC = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST);
    // Cast kartında (/ssh/cast) zemin saydam: diğer kartlarla aynı yarı saydam beyaz kutu görünür
    if (/\/cast\b/.test(location.pathname)) gl.clearColor(0, 0, 0, 0); else gl.clearColor(0.059, 0.09, 0.125, 1);

    this._olaylar();
    try { this._havaKur(); } catch (e) { /* hava efekti isteğe bağlı */ }
    new ResizeObserver(() => this._boyut()).observe(kap);
    this._boyut();
    this.katSec(this.katId, true);
  }

  get kat() { return this.plan.katlar.find(k => k.id === this.katId); }

  // ---- Canlı hava (Open-Meteo): yağmur, kar, bulut, sis, şimşek, gece/gündüz ----
  _havaKur() {
    const c = document.createElement('canvas'); c.className = 'ev3d-hava';
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
    this.tuval.after(c); this.hc = c; this.hx = c.getContext('2d');
    this.hv = { kod: 0, bulut: 0, gun: 1, sic: null, ruzgar: 0 }; this.hp = [];
    const rozet = document.createElement('div'); rozet.className = 'ev3d-havarozet';
    rozet.style.cssText = 'position:absolute;right:8px;bottom:8px;z-index:3;pointer-events:none;font:600 12px system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.35);padding:3px 8px;border-radius:10px;display:none';
    this.kap.append(rozet); this.hrozet = rozet;
    const cek = async () => {
      try {
        const j = await (await fetch('https://api.open-meteo.com/v1/forecast?latitude=40.9&longitude=29.3&current=temperature_2m,weather_code,cloud_cover,is_day,wind_speed_10m&timezone=Europe%2FIstanbul', { cache: 'no-store' })).json();
        const k = j.current; this.hv = { kod: k.weather_code, bulut: k.cloud_cover, gun: k.is_day, sic: k.temperature_2m, ruzgar: k.wind_speed_10m };
        rozet.textContent = `${this._havaAd(k.weather_code)} ${Math.round(k.temperature_2m)}°`; rozet.style.display = '';
        this._havaDongu();
      } catch (e) { /* internet yoksa sessiz */ }
    };
    cek(); this._havaZ = setInterval(cek, 10 * 60 * 1000);
  }
  _havaAd(k) {
    if (k === 0) return this.hv.gun ? '☀️' : '🌙'; if (k <= 2) return this.hv.gun ? '🌤️' : '☁️'; if (k === 3) return '☁️';
    if (k === 45 || k === 48) return '🌫️'; if (k >= 95) return '⛈️'; if ((k >= 71 && k <= 77) || k === 85 || k === 86) return '❄️'; return '🌧️';
  }
  _havaDongu() {
    if (this._havaR) return;
    const dongu = () => {
      this._havaR = requestAnimationFrame(dongu);
      if (document.hidden) return;
      const c = this.hc, x = this.hx, W = c.width = this.tuval.width, H = c.height = this.tuval.height;
      const { kod, bulut, gun, ruzgar } = this.hv;
      x.clearRect(0, 0, W, H);
      const kar = (kod >= 71 && kod <= 77) || kod === 85 || kod === 86, yagmur = !kar && ((kod >= 51 && kod <= 67) || (kod >= 80 && kod <= 82) || kod >= 95);
      const siddet = (kod === 65 || kod === 67 || kod === 82 || kod >= 95 || kod === 75) ? 1 : (kod === 63 || kod === 81 || kod === 73) ? 0.6 : 0.3;
      if (!gun) { x.fillStyle = 'rgba(8,16,48,0.38)'; x.fillRect(0, 0, W, H); }
      const gri = Math.min(bulut / 100, 1) * 0.28 + (yagmur || kar ? 0.12 : 0);
      if (gri > 0.02) { x.fillStyle = `rgba(90,100,115,${gri})`; x.fillRect(0, 0, W, H); }
      if (kod === 45 || kod === 48) { x.fillStyle = 'rgba(220,225,230,0.38)'; x.fillRect(0, 0, W, H); }
      const t = performance.now() / 1000, nb = Math.round(bulut / 100 * 7);
      for (let i = 0; i < nb; i++) {
        const bx = ((i * 0.37 + t * 0.006 * (1 + i % 3)) % 1.4 - 0.2) * W, by = (0.08 + (i * 0.23) % 0.5) * H, r = H * (0.10 + (i % 3) * 0.04);
        const g = x.createRadialGradient(bx, by, 0, bx, by, r * 2);
        g.addColorStop(0, `rgba(${gun ? '255,255,255' : '150,160,185'},0.22)`); g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g; x.fillRect(bx - r * 2, by - r * 2, r * 4, r * 4);
      }
      if (gun && kod <= 1) { const g = x.createRadialGradient(W * 0.85, 0, 0, W * 0.85, 0, H * 0.7); g.addColorStop(0, 'rgba(255,236,160,0.45)'); g.addColorStop(1, 'rgba(255,236,160,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
      const hedef = yagmur ? Math.round(120 + 380 * siddet) : kar ? Math.round(100 + 200 * siddet) : 0;
      while (this.hp.length < hedef) this.hp.push({ x: Math.random() * W, y: Math.random() * H, h: 0.6 + Math.random() * 0.8 });
      if (this.hp.length > hedef) this.hp.length = hedef;
      const r = Math.max(1, W / 900), rz = Math.min(ruzgar || 0, 40) / 40;
      x.strokeStyle = 'rgba(175,205,240,0.6)'; x.fillStyle = 'rgba(255,255,255,0.85)'; x.lineWidth = r;
      for (const p of this.hp) {
        if (yagmur) { const v = 22 * r * p.h; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - rz * 6 * r, p.y + v); x.stroke(); p.y += v * 0.9; p.x -= rz * 5 * r; }
        else { x.beginPath(); x.arc(p.x, p.y, 1.6 * r * p.h, 0, 6.3); x.fill(); p.y += 2.2 * r * p.h; p.x += Math.sin((p.y + p.h * 99) / (40 * r)) * 0.8 * r - rz * 2 * r; }
        if (p.y > H) { p.y = -10; p.x = Math.random() * W; } if (p.x < -20) p.x = W + 10; if (p.x > W + 20) p.x = -10;
      }
      if (kod >= 95) { this._sim = (this._sim || 0) - 1; if (this._sim < -240 && Math.random() < 0.01) this._sim = 6; if (this._sim > 0) { x.fillStyle = `rgba(255,255,255,${0.15 + 0.08 * this._sim})`; x.fillRect(0, 0, W, H); } }
    };
    this._havaR = requestAnimationFrame(dongu);
  }

  katSec(id, anlik = false) {
    this.katId = id;
    this._geometri();
    this._etiketler();
    this._ikonlar();
    this.genel(anlik);
  }

  duvarYuksekligi(h) { this.duvarH = h; this._geometri(); this._iste(); }

  /** cihazlar: [{id, oda, x, z, h, tur, acik, cevrimici, ad, yazi}] — yalnız bu katın odaları çizilir */
  cihazlariAyarla(liste) {
    this.cihazlar = liste;
    const isikli = new Set(liste.filter(c => c.tur === 'isik' && c.acik && c.cevrimici).map(c => c.oda));
    const degisti = isikli.size !== this.isikliOdalar.size || [...isikli].some(o => !this.isikliOdalar.has(o));
    this.isikliOdalar = isikli;
    if (degisti) this._geometri();
    const once = this.ikonlar ? this.ikonlar.size : 0;
    this._ikonlar();
    if (this.ikonlar.size !== once) this._yenidenSigdir(); // simgeler gelince sığdırmayı simgelerle yenile
  }

  _geometri() {
    const { d, sinir } = katGeometri(this.kat, { duvarH: this.duvarH, isikliOdalar: this.isikliOdalar });
    this.sinir = sinir;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bP); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d.p), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bN); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d.n), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.bC); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d.c), gl.STATIC_DRAW);
    this.say = d.p.length / 3;
    this._iste();
  }

  _etiketler() {
    this.katman.querySelectorAll('.ev3d-oda').forEach(e => e.remove());
    this.etiketler = this.kat.odalar.map(o => {
      const e = document.createElement('button');
      e.className = 'ev3d-oda'; e.textContent = o.ad;
      e.addEventListener('click', () => this.odayaGit(o.id));
      this.katman.append(e);
      const m = o.merkez || [o.x + o.en / 2, o.z + o.boy / 2]; // oda ortası (gerçek şekilli odada içerideki bir nokta)
      return { e, p: [m[0], 0.05, m[1]] };
    });
  }

  _ikonlar() {
    const odalar = new Set(this.kat.odalar.map(o => o.id));
    const gorunen = this.cihazlar.filter(c => odalar.has(c.oda));
    this.ikonlar = this.ikonlar || new Map();
    for (const [id, x] of this.ikonlar) if (!gorunen.some(c => c.id === id)) { x.e.remove(); this.ikonlar.delete(id); }
    for (const c of gorunen) {
      let x = this.ikonlar.get(c.id);
      if (!x) {
        const e = document.createElement('button'), id = c.id;
        e.addEventListener('click', ev => {
          ev.stopPropagation();
          if (performance.now() - (this._tikEngel || 0) < 350) return; // sürükleme bitişi tıklama sayılmasın
          this.se.cihazaDokun && this.se.cihazaDokun(id);
        });
        this._ikonSurukle(e, id);
        this.katman.append(e);
        x = { e }; this.ikonlar.set(c.id, x);
      }
      if (!(this._surukle && this._surukle.id === c.id)) x.p = [c.x, c.h ?? 1.0, c.z];
      const uyari = (c.tur === 'kontak' || c.tur === 'hareket') && c.acik;
      x.e.className = ['ev3d-ikon', 'tur-' + c.tur, c.acik && !uyari && 'acik', uyari && 'uyari', !c.cevrimici && 'kapali'].filter(Boolean).join(' ');
      x.e.title = c.ad;
      x.e.innerHTML = `<span>${c.simge || '•'}</span>${c.yazi ? `<small>${c.yazi}</small>` : ''}`;
    }
    this._iste();
  }

  // --- kamera
  _goz() {
    const k = this.kam, cp = Math.cos(k.pitch);
    return [k.hedef[0] + k.uzak * cp * Math.sin(k.yaw), k.hedef[1] + k.uzak * Math.sin(k.pitch), k.hedef[2] + k.uzak * cp * Math.cos(k.yaw)];
  }
  _git(hedefKam, anlik) {
    const son = { ...this.kam, ...hedefKam };
    if (anlik) { this.kam = son; this.anim = null; this._iste(); return; }
    // en kısa yaw yolu
    let dy = son.yaw - this.kam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); son.yaw = this.kam.yaw + dy;
    this.anim = { bas: { ...this.kam, hedef: [...this.kam.hedef] }, son, t0: performance.now(), sure: 650 };
    this._iste();
  }
  /** Dikey (telefon) ekranda yatay sığması için uzaklık çarpanı */
  _oranCarpan() {
    const a = this.kap.clientWidth / Math.max(this.kap.clientHeight, 1);
    return (a < 1 ? Math.min(1 / a, 2.2) * 0.85 : 1) * (this.se.uzakCarpan || 1);
  }
  // Evi ekrana sığdır: kat, duvar üstleri, oda adları ve cihaz simgeleri; üstte düğmelerin altı sınır (se.ustBosluk).
  // Kutu küçükse (sayfa henüz yerleşmemiş) null döner; boyut gelince _boyut() yeniden sığdırır.
  _sigdir(yaw, pitch) {
    const W = this.kap.clientWidth, H = this.kap.clientHeight;
    if (W < 60 || H < 60 || !this.sinir) return null;
    const s = this.sinir, pay = this.se.kenarPay ?? 20, ust = Math.max(0, (this.se.ustBosluk && this.se.ustBosluk()) || 0);
    const alan = { x0: pay, x1: W - pay, y0: ust + pay * 0.6, y1: H - pay };
    if (alan.x1 - alan.x0 < 40 || alan.y1 - alan.y0 < 40) return null;
    const pts = [];
    // Odaların kendi köşeleri (L biçimli katta boş köşe hesaba girmesin), yoksa katın sınır kutusu
    const odalar = (this.kat.odalar || []).filter(o => o.en > 0 && o.boy > 0);
    if (odalar.length) { for (const o of odalar) for (const x of [o.x, o.x + o.en]) for (const z of [o.z, o.z + o.boy]) for (const y of [0, this.duvarH]) pts.push([x, y, z]); }
    else for (const x of [s.minX, s.maxX]) for (const z of [s.minZ, s.maxZ]) for (const y of [0, this.duvarH]) pts.push([x, y, z]);
    for (const e of this.etiketler || []) pts.push(e.p);
    for (const x of (this.ikonlar || new Map()).values()) if (x.p) pts.push(x.p);
    const kutu = (km) => {
      const eski = this.kam; this.kam = km; const M = this._matris(); this.kam = eski;
      let a = [1e9, 1e9, -1e9, -1e9];
      for (const p of pts) {
        const x = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13];
        const w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15];
        if (w <= 0.05) return null;
        const sx = (x / w + 1) / 2 * W, sy = (1 - y / w) / 2 * H;
        a = [Math.min(a[0], sx), Math.min(a[1], sy), Math.max(a[2], sx), Math.max(a[3], sy)];
      }
      return a;
    };
    const merkez = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
    const km = { hedef: [(s.minX + s.maxX) / 2, 0, (s.minZ + s.maxZ) / 2], uzak: 20, yaw, pitch };
    for (let tur = 0; tur < 6; tur++) {
      let lo = 2.5, hi = 120;
      for (let i = 0; i < 28; i++) {
        const m = (lo + hi) / 2, b = kutu({ ...km, uzak: m });
        if (b && b[2] - b[0] <= alan.x1 - alan.x0 && b[3] - b[1] <= alan.y1 - alan.y0) hi = m; else lo = m;
      }
      km.uzak = hi;
      // Ortala: hedefi yerde iki yönde deneyip ekrandaki kaymayı ölç (2×2 çöz)
      const b0 = kutu(km); if (!b0) break;
      const c0 = merkez(b0), dx = (alan.x0 + alan.x1) / 2 - c0[0], dy = (alan.y0 + alan.y1) / 2 - c0[1];
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) break;
      const e = 0.1, sy = Math.sin(yaw), cy = Math.cos(yaw), u1 = [cy, 0, -sy], u2 = [sy, 0, cy];
      const kay = (u) => { const b = kutu({ ...km, hedef: km.hedef.map((v, i) => v + u[i] * e) }); if (!b) return null; const c = merkez(b); return [(c[0] - c0[0]) / e, (c[1] - c0[1]) / e]; };
      const j1 = kay(u1), j2 = kay(u2); if (!j1 || !j2) break;
      const det = j1[0] * j2[1] - j2[0] * j1[1]; if (Math.abs(det) < 1e-6) break;
      const a = (dx * j2[1] - j2[0] * dy) / det, c = (j1[0] * dy - dx * j1[1]) / det;
      km.hedef = km.hedef.map((v, i) => v + u1[i] * a + u2[i] * c);
    }
    return km;
  }
  genel(anlik = false) {
    this.gorunumAd = 'genel';
    const k = this._sigdir(0.6, 0.95);
    if (k) return this._git(k, anlik);
    const s = this.sinir, gen = Math.max(s.maxX - s.minX, s.maxZ - s.minZ);
    this._git({ hedef: [(s.minX + s.maxX) / 2, 0, (s.minZ + s.maxZ) / 2], uzak: (gen * 1.35 + 3) * this._oranCarpan(), pitch: 0.95, yaw: 0.6 }, anlik);
  }
  ustten(anlik = false) {
    this.gorunumAd = 'ustten';
    const k = this._sigdir(0, 1.55);
    if (k) return this._git(k, anlik);
    const s = this.sinir, gen = Math.max(s.maxX - s.minX, (s.maxZ - s.minZ) * 1.3);
    this._git({ hedef: [(s.minX + s.maxX) / 2, 0, (s.minZ + s.maxZ) / 2], uzak: (gen * 1.3 + 2) * this._oranCarpan(), pitch: 1.55, yaw: 0 }, anlik);
  }
  // Kutu boyutu / simge sayısı değişince seçili bakışı (kullanıcı kamerayı oynatmadıysa) yeniden sığdır
  _yenidenSigdir() {
    if (this.gorunumAd === 'genel') this.genel(true); else if (this.gorunumAd === 'ustten') this.ustten(true);
  }
  odayaGit(id) {
    const o = this.kat.odalar.find(x => x.id === id); if (!o) return;
    this.gorunumAd = null;
    this._git({ hedef: [o.x + o.en / 2, 0, o.z + o.boy / 2], uzak: (Math.max(o.en, o.boy) * 1.25 + 2.5) * this._oranCarpan(), pitch: 1.05 });
    this.se.odayaDokun && this.se.odayaDokun(id);
  }

  _matris() {
    const W = this.tuval.width, H = this.tuval.height;
    return carp(perspektif(0.8, W / H, 0.1, 200), bakis(this._goz(), this.kam.hedef));
  }

  _iste() { if (!this._raf) this._raf = requestAnimationFrame(() => { this._raf = 0; this._ciz(); }); }

  _ciz() {
    if (this.anim) {
      const a = this.anim, t = Math.min((performance.now() - a.t0) / a.sure, 1), e = 1 - Math.pow(1 - t, 3);
      const L = (x, y) => x + (y - x) * e;
      this.kam = { hedef: a.bas.hedef.map((v, i) => L(v, a.son.hedef[i])), uzak: L(a.bas.uzak, a.son.uzak), yaw: L(a.bas.yaw, a.son.yaw), pitch: L(a.bas.pitch, a.son.pitch) };
      if (t < 1) this._iste(); else this.anim = null;
    }
    const gl = this.gl, M = this._matris();
    gl.viewport(0, 0, this.tuval.width, this.tuval.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.pr);
    gl.uniformMatrix4fv(this.uM, false, new Float32Array(M));
    for (const [b, a] of [[this.bP, this.aP], [this.bN, this.aN], [this.bC, this.aC]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 0, 0);
    }
    gl.drawArrays(gl.TRIANGLES, 0, this.say);

    // HTML katmanı: 3D noktaları ekrana yansıt
    const W = this.kap.clientWidth, H = this.kap.clientHeight;
    const yansit = p => {
      const x = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13];
      const w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15];
      if (w <= 0.01) return null;
      return [(x / w + 1) / 2 * W, (1 - y / w) / 2 * H, w];
    };
    const yerlestir = (e, p) => {
      const s = yansit(p);
      if (!s) { e.style.display = 'none'; return; }
      e.style.display = '';
      e.style.transform = `translate(${s[0].toFixed(1)}px, ${s[1].toFixed(1)}px) translate(-50%, -50%)`;
      e.style.zIndex = String(1000 - Math.round(s[2] * 10));
    };
    for (const x of this.etiketler) yerlestir(x.e, x.p);
    for (const x of this.ikonlar.values()) yerlestir(x.e, x.p);
    this.katman.classList.toggle('uzak', this.kam.uzak > 13);
  }

  _boyut() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.tuval.width = Math.max(1, Math.round(this.kap.clientWidth * dpr));
    this.tuval.height = Math.max(1, Math.round(this.kap.clientHeight * dpr));
    const boy = this.kap.clientWidth + 'x' + this.kap.clientHeight;
    if (boy !== this._sonBoy) { this._sonBoy = boy; this._yenidenSigdir(); }
    this._iste();
  }

  /** Ekran noktasından yatay düzleme (yükseklik yy) ışın → {x, z, oda|null} */
  _zeminNokta(sx, sy, yy = 0.03) {
    const goz = this._goz(), f = birim(fark(this.kam.hedef, goz)), r = birim(capraz(f, [0, 1, 0])), u = capraz(r, f);
    const W = this.kap.clientWidth, H = this.kap.clientHeight, tn = Math.tan(0.4);
    const nx = (sx / W) * 2 - 1, ny = 1 - (sy / H) * 2;
    const yon = birim([0, 1, 2].map(i => f[i] + r[i] * nx * tn * (W / H) + u[i] * ny * tn));
    if (yon[1] >= -1e-4 || goz[1] <= yy) return null;
    const t = (yy - goz[1]) / yon[1], x = goz[0] + yon[0] * t, z = goz[2] + yon[2] * t;
    const iz = this.kat.izgara;
    const oda = iz ? (this.kat.odalar[izgaraOda(iz, Math.floor(x / iz.boyut), Math.floor(z / iz.boyut))] || null)
      : (this.kat.odalar.find(o => x >= o.x && x <= o.x + o.en && z >= o.z && z <= o.z + o.boy) || null);
    return { x, z, oda };
  }
  _odaBul(sx, sy) { const p = this._zeminNokta(sx, sy); return p ? p.oda : null; }

  /** Düzenleme modu: simgeler sürüklenir, simgeye dokunmak yine paneli açar. */
  duzenlemeAyarla(acik) { this.duzenleme = !!acik; this.kap.classList.toggle('duzenle', this.duzenleme); }

  _ikonSurukle(e, id) {
    e.addEventListener('pointerdown', ev => {
      if (!this.duzenleme) return;
      ev.preventDefault(); ev.stopPropagation();
      e.setPointerCapture(ev.pointerId);
      this._surukle = { id, x0: ev.clientX, y0: ev.clientY, oynadi: false, son: null };
    });
    e.addEventListener('pointermove', ev => {
      const s = this._surukle; if (!s || s.id !== id) return;
      if (!s.oynadi && Math.hypot(ev.clientX - s.x0, ev.clientY - s.y0) < 6) return;
      s.oynadi = true;
      const x = this.ikonlar.get(id); if (!x) return;
      const r = this.tuval.getBoundingClientRect();
      const z = this._zeminNokta(ev.clientX - r.left, ev.clientY - r.top, x.p[1]);
      if (!z) return;
      x.p = [z.x, x.p[1], z.z]; s.son = z;
      e.classList.toggle('gecersiz', !z.oda);
      this._iste();
    });
    const birak = () => {
      const s = this._surukle; if (!s || s.id !== id) return;
      this._surukle = null;
      e.classList.remove('gecersiz');
      if (!s.oynadi) return;
      this._tikEngel = performance.now();
      if (s.son && s.son.oda) {
        const o = s.son.oda, pay = 0.25;
        // ızgaralı (gerçek şekilli) odada nokta zaten oda hücresinde; dikdörtgen odada kenardan içeri sabitle
        const x = this.kat.izgara ? s.son.x : Math.min(Math.max(s.son.x, o.x + pay), o.x + o.en - pay);
        const z = this.kat.izgara ? s.son.z : Math.min(Math.max(s.son.z, o.z + pay), o.z + o.boy - pay);
        this.se.cihazTasindi && this.se.cihazTasindi(id, { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, oda: o.id });
      } else this._ikonlar(); // oda dışına bırakıldı → eski yerine dön
    };
    e.addEventListener('pointerup', birak);
    e.addEventListener('pointercancel', birak);
  }

  _olaylar() {
    const el = this.tuval, isaret = new Map();
    let bas = null, onceki = null;
    el.style.touchAction = 'none';
    const ikiNokta = () => { const [a, b] = [...isaret.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
    const kaydir = (dx, dy) => {
      const k = this.kam, s = k.uzak * 0.0016, sy = Math.sin(k.yaw), cy = Math.cos(k.yaw);
      k.hedef = [k.hedef[0] - cy * dx * s - sy * dy * s, 0, k.hedef[2] + sy * dx * s - cy * dy * s];
    };
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId);
      isaret.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.anim = null;
      if (isaret.size === 1) bas = { x: e.clientX, y: e.clientY, t: performance.now(), dugme: e.button, shift: e.shiftKey };
      else { bas = null; onceki = ikiNokta(); }
    });
    el.addEventListener('pointermove', e => {
      const p = isaret.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (isaret.size === 2) {
        const s = ikiNokta();
        this.gorunumAd = null;
        if (onceki) { this.kam.uzak = Math.min(Math.max(this.kam.uzak * onceki.d / Math.max(s.d, 1), 2.5), 45); kaydir(s.mx - onceki.mx, s.my - onceki.my); }
        onceki = s;
      } else if (bas && (bas.dugme === 2 || bas.shift)) { this.gorunumAd = null; kaydir(dx, dy); }
      else {
        if (Math.abs(dx) + Math.abs(dy) > 0) this.gorunumAd = null;
        this.kam.yaw -= dx * 0.008;
        this.kam.pitch = Math.min(Math.max(this.kam.pitch + dy * 0.006, 0.25), 1.55);
      }
      this._iste();
    });
    const bitir = e => {
      const p = isaret.get(e.pointerId);
      if (p && bas && isaret.size === 1 && Math.hypot(p.x - bas.x, p.y - bas.y) < 8 && performance.now() - bas.t < 450) {
        const r = el.getBoundingClientRect(), z = this._zeminNokta(e.clientX - r.left, e.clientY - r.top);
        // Düzenlemede yerleştirme bekleyen cihaz varsa dokunulan yere konur; yoksa odaya yakınlaşılır.
        const isledi = z && this.duzenleme && this.se.zemineDokun && this.se.zemineDokun(z);
        if (!isledi && z && z.oda) this.odayaGit(z.oda.id);
      }
      isaret.delete(e.pointerId);
      if (isaret.size < 2) onceki = null;
      if (isaret.size === 0) bas = null;
    };
    el.addEventListener('pointerup', bitir);
    el.addEventListener('pointercancel', e => { isaret.delete(e.pointerId); bas = null; onceki = null; });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => {
      e.preventDefault();
      this.anim = null; this.gorunumAd = null;
      this.kam.uzak = Math.min(Math.max(this.kam.uzak * Math.exp(e.deltaY * 0.0012), 2.5), 45);
      this._iste();
    }, { passive: false });
  }
}
