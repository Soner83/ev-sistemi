// Robot süpürge haritalarından 3D kat planı üretir (salt okur; hiçbir cihaza komut göndermez).
// Kaynak: Xiaomi köprüsünün GET /xiaomi/api/supurge/harita?d=ust|alt (5 cm/piksel; odalar renkli).
// Çıktı: ../plan-ev.json  (şema: docs/PLAN-SEMA.md, "izgara" alanı)
// Kullanım: node araclar/haritadan-plan.mjs
import fs from 'node:fs';

const TABAN = 'http://192.168.1.112:1880';
const PX = 0.05;        // metre / piksel
const HUCRE = 2;        // 2×2 piksel = 10 cm hücre
// Süpürge oda numarası → oda (kullanıcının 2026-11-26 tarifi: renklerle)
const KATLAR = [
  { id: 'ust', ad: 'Üst Kat', d: 'ust', odalar: {
    3: { id: 'oturma', ad: 'Oturma Odası', tip: 'salon' },     // sarı
    4: { id: 'yemek', ad: 'Yemek Odası', tip: 'yemek' },       // mor
    5: { id: 'hol', ad: 'Hol', tip: 'antre' },                 // kırmızı
    6: { id: 'mutfak', ad: 'Mutfak', tip: 'mutfak' },          // küçük olan
  } },
  { id: 'alt', ad: 'Alt Kat', d: 'alt', odalar: {
    1: { id: 'yatak', ad: 'Yatak Odası', tip: 'yatak' },       // turuncu
    2: { id: 'cocuk', ad: 'Çocuk Odası', tip: 'cocuk' },       // yeşil
    3: { id: 'koridor', ad: 'Koridor', tip: 'koridor' },       // sarı
  } },
];

async function katUret(k) {
  const j = await (await fetch(`${TABAN}/xiaomi/api/supurge/harita?d=${k.d}`)).json();
  if (!j.ok) throw new Error(k.d + ' haritası alınamadı');
  const px = Buffer.from(j.px, 'base64'), W = j.w, H = j.h;
  const kodlar = Object.keys(k.odalar).map(Number);
  const sira = new Map(kodlar.map((v, i) => [v, i]));

  // 1) 2×2 piksel → hücre: içindeki oda piksellerinin çoğunluğu (kenar/duvar pikselleri sayılmaz)
  const gw = Math.ceil(W / HUCRE), gh = Math.ceil(H / HUCRE);
  let g = new Int16Array(gw * gh).fill(-1);
  for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
    const say = new Map();
    for (let dy = 0; dy < HUCRE; dy++) for (let dx = 0; dx < HUCRE; dx++) {
      const x = cx * HUCRE + dx, y = cy * HUCRE + dy; if (x >= W || y >= H) continue;
      const v = px[y * W + x]; if (sira.has(v)) say.set(v, (say.get(v) || 0) + 1);
    }
    let en = -1, n = 0; for (const [v, c] of say) if (c > n) { n = c; en = v; }
    if (en >= 0) g[cy * gw + cx] = sira.get(en);
  }
  // 2) Oda kenar çizgileri ve küçük delikler: boş hücre, komşularının çoğu aynı odaysa o odaya katılır (3 tur)
  for (let tur = 0; tur < 3; tur++) {
    const y2 = g.slice();
    for (let cy = 0; cy < gh; cy++) for (let cx = 0; cx < gw; cx++) {
      if (g[cy * gw + cx] >= 0) continue;
      const say = new Map();
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, y = cy + dy; if ((dx || dy) && x >= 0 && y >= 0 && x < gw && y < gh) { const v = g[y * gw + x]; if (v >= 0) say.set(v, (say.get(v) || 0) + 1); }
      }
      let en = -1, n = 0; for (const [v, c] of say) if (c > n) { n = c; en = v; }
      if (n >= 4) y2[cy * gw + cx] = en;
    }
    g = y2;
  }
  // 3) Her odada yalnız en büyük parça kalsın (süpürge haritasındaki kırıntılar atılır)
  const gor = new Int32Array(gw * gh).fill(-1);
  const parcalar = [];
  for (let i = 0; i < gw * gh; i++) {
    if (g[i] < 0 || gor[i] >= 0) continue;
    const id = parcalar.length, yigin = [i], hucreler = []; gor[i] = id;
    while (yigin.length) { const c = yigin.pop(); hucreler.push(c); const x = c % gw, y = (c / gw) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue; const n2 = ny * gw + nx; if (gor[n2] < 0 && g[n2] === g[i]) { gor[n2] = id; yigin.push(n2); } } }
    parcalar.push({ oda: g[i], hucreler });
  }
  const enBuyuk = new Map();
  for (const p of parcalar) if (!enBuyuk.has(p.oda) || enBuyuk.get(p.oda).hucreler.length < p.hucreler.length) enBuyuk.set(p.oda, p);
  for (const p of parcalar) if (enBuyuk.get(p.oda) !== p) for (const c of p.hucreler) g[c] = -1;

  // 4) Kırp; y eksenini çevir (süpürge kartındaki ve Mi Home'daki yön: harita y yukarı)
  let x0 = gw, x1 = -1, y0 = gh, y1 = -1;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (g[y * gw + x] >= 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, s = PX * HUCRE;
  const hc = (cx, cz) => g[(y1 - cz) * gw + (x0 + cx)]; // cz = 0 kuzey (ekranda üst)
  let veri = '';
  for (let cz = 0; cz < h; cz++) for (let cx = 0; cx < w; cx++) { const v = hc(cx, cz); veri += v < 0 ? '.' : String.fromCharCode(97 + v); }

  const odalar = kodlar.map((kod, i) => {
    let ax = w, bx = -1, az = h, bz = -1, sx = 0, sz = 0, n = 0; const liste = [];
    for (let cz = 0; cz < h; cz++) for (let cx = 0; cx < w; cx++) if (hc(cx, cz) === i) { ax = Math.min(ax, cx); bx = Math.max(bx, cx); az = Math.min(az, cz); bz = Math.max(bz, cz); sx += cx; sz += cz; n++; liste.push([cx, cz]); }
    if (!n) throw new Error(`${k.ad}: ${k.odalar[kod].ad} haritada yok`);
    // Etiket yeri: ağırlık merkezine en yakın oda hücresi (şekil düzensizse bile oda içinde kalsın)
    const mx = sx / n, mz = sz / n; let iyi = liste[0], d0 = Infinity;
    for (const p of liste) { const d = (p[0] - mx) ** 2 + (p[1] - mz) ** 2; if (d < d0) { d0 = d; iyi = p; } }
    const r = v => Math.round(v * 100) / 100;
    return { ...k.odalar[kod], x: r(ax * s), z: r(az * s), en: r((bx - ax + 1) * s), boy: r((bz - az + 1) * s),
      merkez: [r((iyi[0] + 0.5) * s), r((iyi[1] + 0.5) * s)], alan: r(n * s * s), kapilar: [], pencereler: [], mobilya: [] };
  });
  return { id: k.id, ad: k.ad, yukseklik: 0, tavan: 2.7, izgara: { boyut: s, w, h, veri }, odalar };
}

const plan = { surum: 1, birim: 'm', kaynak: 'robot süpürge haritası (' + new Date().toISOString().slice(0, 10) + ')', katlar: [], cihazlar: [] };
for (const k of KATLAR) plan.katlar.push(await katUret(k));
fs.writeFileSync(new URL('../plan-ev.json', import.meta.url), JSON.stringify(plan));
for (const k of plan.katlar) console.log(k.ad, `${k.izgara.w}×${k.izgara.h} hücre`, k.odalar.map(o => `${o.ad} ${o.alan} m²`).join(', '));
