// 2026-12-09: 3D ev planı, kullanıcının verdiği kat planı resimlerinden (xiaomi-kopru\kat-plani\ust-kat.jpg, alt-kat.jpg).
// Ölçüler resimden elle okundu (resim pikseli, duvar ortası). İki resim aynı ölçekte kırpılmamış: orijinal pikseline
// çevrilir (Üst: 95 + x·1,745 / 55 + y·1,745; Alt: 95 + x·1,56 / 240 + y·1,56), sağ ve alt dış duvarlar iki katta üst üste gelir.
// 1 orijinal piksel = 0,006 m (Oturma Odası ≈ 16 m², süpürge ölçümüne yakın).
// Kullanım: node araclar/resimden-plan.mjs [eski-plan.json] → plan-ev.json (cihazsız) + plan-yeni.json (cihazlar taşınmış)
import fs from 'node:fs';

const S = 0.1, M = 0.006, OX = 129, OZ = 90; // hücre (m), m/orijinal piksel, orijin (orijinal piksel)
const DON = { ust: { ox: 95, oy: 55, k: 1.745 }, alt: { ox: 95, oy: 240, k: 1.56 } };
const X = (kat, x) => ((DON[kat].ox + x * DON[kat].k) - OX) * M;
const Z = (kat, y) => ((DON[kat].oy + y * DON[kat].k) - OZ) * M;
const H = (v) => Math.round(v / S); // metre → hücre çizgisi

// Odalar: [id, ad, tip, [x0,y0,x1,y1]...] (resim pikseli, ilk dikdörtgen = ana dikdörtgen, cihaz taşıma ve etiket)
const KAT = {
  ust: { ad: 'Üst Kat', odalar: [
    ['oturma', 'Oturma Odası', 'salon', [22, 20, 362, 452]],
    ['yemek', 'Yemek Odası', 'yemek', [362, 20, 708, 387]],
    ['mutfak', 'Mutfak', 'mutfak', [22, 452, 268, 978]],
    ['hol', 'Hol', 'antre', [268, 452, 458, 978], [362, 387, 458, 452]],
    ['wc', 'WC', 'banyo', [458, 387, 708, 532]],
    ['ust_depo', 'Kiler', 'diger', [458, 532, 708, 660]],
    ['ust_merdiven', 'Merdiven', 'merdiven', [458, 660, 708, 978]],
  ],
  // kapı: ['d', x, y0, y1] dikey duvar · ['y', y, x0, x1] yatay duvar
  kapilar: [['y', 452, 285, 350], ['y', 387, 375, 445], ['d', 268, 510, 580], ['d', 458, 450, 515], ['d', 458, 580, 650], ['d', 458, 680, 960], ['y', 978, 285, 360]],
  pencereler: [['y', 20, 120, 280], ['y', 20, 455, 605], ['d', 22, 170, 325], ['d', 22, 665, 810], ['d', 708, 555, 640]],
  // mobilya: [oda, tip, x, y, açı] (merkez, resim pikseli)
  mobilya: [
    ['oturma', 'kanepe', 195, 95, 0], ['oturma', 'koltuk', 68, 145, 0], ['oturma', 'sehpa', 80, 255, 0], ['oturma', 'kanepe', 321, 262, 90],
    ['oturma', 'hali', 200, 260, 90], ['oturma', 'tv', 150, 425, 180],
    ['yemek', 'masa', 530, 195, 90], ['yemek', 'sandalye', 458, 135, 0], ['yemek', 'sandalye', 458, 195, 0], ['yemek', 'sandalye', 458, 255, 0],
    ['yemek', 'sandalye', 602, 135, 0], ['yemek', 'sandalye', 602, 195, 0], ['yemek', 'sandalye', 602, 255, 0], ['yemek', 'dolap', 650, 85, 0],
    ['yemek', 'tv', 540, 368, 180],
    ['mutfak', 'buzdolabi', 78, 525, 0], ['mutfak', 'tezgah', 145, 915, 180], ['mutfak', 'tezgahk', 237, 690, 90],
    ['hol', 'komodin', 418, 945, 0],
    ['wc', 'lavabo', 515, 418, 0], ['wc', 'klozet', 662, 485, 270],
  ] },
  alt: { ad: 'Alt Kat', odalar: [
    ['yatak', 'Yatak Odası', 'yatak', [22, 20, 425, 492]],
    ['cocuk', 'Çocuk Odası', 'cocuk', [425, 20, 790, 365]],
    ['koridor', 'Koridor', 'koridor', [425, 365, 545, 970]],
    ['banyo', 'Banyo', 'banyo', [545, 365, 790, 578]],
    ['alt_depo', 'Depo', 'diger', [545, 578, 790, 755]],
    ['alt_merdiven', 'Merdiven', 'merdiven', [545, 755, 790, 970]],
  ],
  kapilar: [['d', 425, 400, 470], ['y', 365, 445, 520], ['d', 545, 465, 535], ['d', 545, 635, 705], ['d', 545, 770, 960]],
  pencereler: [['d', 22, 180, 330], ['y', 20, 515, 690]],
  mobilya: [
    ['yatak', 'yatak', 205, 150, 0], ['yatak', 'komodin', 100, 80, 0], ['yatak', 'komodin', 305, 80, 0],
    ['yatak', 'dolap', 100, 458, 180], ['yatak', 'dolap', 230, 458, 180], ['yatak', 'calisma', 398, 292, 90],
    ['cocuk', 'tekyatak', 727, 268, 180], ['cocuk', 'calisma', 738, 110, 90], ['cocuk', 'dolap', 456, 170, 90],
    ['banyo', 'lavabo', 615, 400, 0], ['banyo', 'dus', 718, 418, 0], ['banyo', 'klozet', 742, 515, 270],
  ] },
};

const r2 = (v) => Math.round(v * 100) / 100;
const katlar = [];
for (const [kid, k] of Object.entries(KAT)) {
  const dik = k.odalar.flatMap((o) => o.slice(3));
  const w = H(Math.max(...dik.map((d) => X(kid, d[2])))), h = H(Math.max(...dik.map((d) => Z(kid, d[3]))));
  const g = Array.from({ length: h }, () => Array(w).fill('.'));
  k.odalar.forEach((o, i) => { for (const d of o.slice(3)) {
    for (let z = H(Z(kid, d[1])); z < H(Z(kid, d[3])); z++) for (let x = H(X(kid, d[0])); x < H(X(kid, d[2])); x++) g[z][x] = String.fromCharCode(97 + i);
  } });
  const odalar = k.odalar.map(([id, ad, tip, ...d], i) => {
    const hc = []; g.forEach((s, z) => s.forEach((c, x) => { if (c === String.fromCharCode(97 + i)) hc.push([x, z]); }));
    const x0 = Math.min(...hc.map((c) => c[0])), x1 = Math.max(...hc.map((c) => c[0])) + 1, z0 = Math.min(...hc.map((c) => c[1])), z1 = Math.max(...hc.map((c) => c[1])) + 1;
    const a = d[0], ana = [X(kid, a[0]), Z(kid, a[1]), X(kid, a[2]), Z(kid, a[3])];
    return { id, ad, tip, x: r2(x0 * S), z: r2(z0 * S), en: r2((x1 - x0) * S), boy: r2((z1 - z0) * S),
      merkez: [r2((ana[0] + ana[2]) / 2), r2((ana[1] + ana[3]) / 2)], alan: r2(hc.length * S * S), ana: ana.map(r2),
      mobilya: k.mobilya.filter((m) => m[0] === id).map(([, t, x, y, aci]) => ({ tip: t, x: r2(X(kid, x)), z: r2(Z(kid, y)), aci })) };
  });
  const cizgi = (t) => t[0] === 'd'
    ? { yon: 'd', hat: H(X(kid, t[1])), bas: H(Z(kid, t[2])), uz: H(Z(kid, t[3])) - H(Z(kid, t[2])) }
    : { yon: 'y', hat: H(Z(kid, t[1])), bas: H(X(kid, t[2])), uz: H(X(kid, t[3])) - H(X(kid, t[2])) };
  katlar.push({ id: kid, ad: k.ad, yukseklik: 0, tavan: 2.7, izgara: { boyut: S, w, h, veri: g.map((s) => s.join('')).join('') },
    kapilar: k.kapilar.map(cizgi), pencereler: k.pencereler.map(cizgi), odalar });
}
const plan = { surum: 1, birim: 'm', kaynak: 'kat-plani-resim', katlar, cihazlar: [] };
fs.writeFileSync(new URL('../plan-ev.json', import.meta.url), JSON.stringify(plan));
for (const k of katlar) console.log(k.id, k.izgara.w + '×' + k.izgara.h, k.odalar.map((o) => o.ad + ' ' + o.alan + 'm²').join(', '));

// Cihazları taşı: eski odadaki göreli yer → yeni odanın ana dikdörtgeni (oda id'leri aynı)
const eskiYol = process.argv[2];
if (eskiYol) {
  const e = JSON.parse(fs.readFileSync(eskiYol, 'utf8')); const eski = e.plan || e;
  const eo = new Map(eski.katlar.flatMap((k) => k.odalar.map((o) => [o.id, o])));
  const yo = new Map(katlar.flatMap((k) => k.odalar.map((o) => [o.id, o])));
  const pay = 0.25, sinir = (v, a, b) => Math.min(Math.max(v, a + pay), b - pay);
  const cihazlar = eski.cihazlar.map((c) => {
    const o = c.oda && eo.get(c.oda), n = c.oda && yo.get(c.oda);
    if (!o || !n) return c;
    const u = (c.x - o.x) / o.en, v = (c.z - o.z) / o.boy, [a0, b0, a1, b1] = n.ana;
    return { ...c, x: r2(sinir(a0 + u * (a1 - a0), a0, a1)), z: r2(sinir(b0 + v * (b1 - b0), b0, b1)) };
  });
  // Banyo ışığı (Alt Kat anahtarı kanal 2) artık yeni Banyo odasında
  const banyo = yo.get('banyo'), b = cihazlar.find((c) => c.seri === '94b56903-dd92-427f-adb8-f4e14fd93319' && String(c.kanal) === '2');
  const yer = { oda: 'banyo', x: banyo.merkez[0], z: banyo.merkez[1], h: 1 };
  if (b) Object.assign(b, yer); else cihazlar.push({ seri: '94b56903-dd92-427f-adb8-f4e14fd93319', kanal: '2', ...yer });
  fs.writeFileSync(new URL('../plan-yeni.json', import.meta.url), JSON.stringify({ ...plan, cihazlar }));
  console.log('cihaz', cihazlar.length, 'yerleşik', cihazlar.filter((c) => c.oda).length);
}
