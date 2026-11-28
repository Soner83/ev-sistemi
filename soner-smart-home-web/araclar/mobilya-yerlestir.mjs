// Izgaralı (süpürge haritasından) katlara oda tipine göre TAHMİNİ mobilya yerleştirir.
// Kapı önleri (0,8 m) boş bırakılır; her parça odanın içinde kalmalı, yoksa atlanır.
// Pencereler çizicide otomatik (ev3d.js izgaraKenarlar) — burada bir şey yazılmaz.
// Kullanım: node araclar/mobilya-yerlestir.mjs <girdi.json> <cikti.json>
//   girdi: plan nesnesi ya da GET /ssh/api/plan yanıtı ({kaynak, plan})
import fs from 'node:fs';

const kaynak = fs.readFileSync(new URL('../ev3d.js', import.meta.url), 'utf8');
const { izgaraKenarlar, izgaraOda } = await import('data:text/javascript,' + encodeURIComponent(kaynak));

const [girdi, cikti] = process.argv.slice(2);
let plan = JSON.parse(fs.readFileSync(girdi, 'utf8'));
if (plan.plan) plan = plan.plan;

// Mobilya ölçüleri (ev3d.js MOBILYA ile aynı): [en (u), derinlik (v)] aci=0 iken
const OLCU = { kanepe: [2.0, 0.9], koltuk: [0.9, 0.9], yatak: [1.6, 2.0], masa: [1.6, 0.9], sandalye: [0.45, 0.45], dolap: [1.2, 0.6],
  tv: [1.6, 0.4], tezgah: [2.4, 0.6], tezgahk: [1.2, 0.6], buzdolabi: [0.7, 0.7], tekyatak: [0.9, 2.0], sehpa: [1.0, 0.55], calisma: [1.1, 0.6],
  hali: [2.0, 1.4], komodin: [0.45, 0.4], portmanto: [1.0, 0.4] };

// Oda şablonları: dikdörtgenin uzun kenarı U, kısa kenarı V (metre). [tip, u, v, rot(0|90)]
const SABLON = {
  salon: (U, V) => [
    ['hali', U / 2, V / 2 + 0.1, 0],
    ['kanepe', U / 2, 0.5, 0], ['sehpa', U / 2, Math.min(1.55, V / 2), 0], ['tv', U / 2, V - 0.25, 0],
    ...(U >= 3.6 ? [['koltuk', 0.5, V / 2, 90]] : []), ...(U >= 4.6 ? [['koltuk', U - 0.5, V / 2, 90]] : []),
  ],
  yemek: (U, V) => [
    ['masa', U / 2, V / 2, 0],
    ...[-0.5, 0, 0.5].flatMap(d => [['sandalye', U / 2 + d, V / 2 - 0.7, 0], ['sandalye', U / 2 + d, V / 2 + 0.7, 0]]),
    ['sandalye', U / 2 - 1.05, V / 2, 0], ['sandalye', U / 2 + 1.05, V / 2, 0],
    ...(V >= 3.3 ? [['dolap', U / 2, 0.3, 0]] : []),
  ],
  mutfak: (U, V) => U >= 3.2
    ? [['tezgah', 1.2, 0.3, 0], ['buzdolabi', U - 0.35, 0.35, 0]]
    : [['tezgahk', 0.6, 0.3, 0], ['tezgahk', U - 0.3, 0.9, 90], ['buzdolabi', 0.35, V - 0.35, 0]], // L tezgah
  yatak: (U, V) => [
    ['yatak', U / 2, 1.0, 0], ['komodin', U / 2 - 1.05, 0.2, 0], ['komodin', U / 2 + 1.05, 0.2, 0],
    ...(V >= 3.2 ? [['dolap', U / 2, V - 0.3, 0]] : U >= 3.8 ? [['dolap', U - 0.3, V / 2, 90]] : []),
    ...(V >= 3.6 ? [['hali', U / 2, 2.4, 0]] : []),
  ],
  cocuk: (U, V) => [
    V >= 2.2 ? ['tekyatak', 0.5, 1.05, 0] : ['tekyatak', 1.05, 0.5, 90], ['calisma', U - 0.6, 0.35, 0],
    ...(V >= 2.8 ? [['dolap', U - 0.65, V - 0.3, 0]] : []), ...(U >= 2.8 && V >= 2.2 ? [['hali', U / 2 + 0.3, V / 2 + 0.3, 0]] : []),
  ],
  antre: () => [['portmanto', 0.55, 0.2, 0]],
};

/** İzinli hücrelerdeki en büyük dikdörtgen (histogram yöntemi). */
function enBuyukDikdortgen(izin, w, h) {
  const yuk = new Array(w).fill(0); let en = { a: 0 };
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) yuk[x] = izin(x, z) ? yuk[x] + 1 : 0;
    const yig = [];
    for (let x = 0; x <= w; x++) {
      const hh = x < w ? yuk[x] : 0;
      while (yig.length && yuk[yig[yig.length - 1]] >= hh) {
        const top = yuk[yig.pop()], sol = yig.length ? yig[yig.length - 1] + 1 : 0, gen = x - sol;
        if (top * gen > en.a) en = { a: top * gen, x: sol, z: z - top + 1, w: gen, h: top };
      }
      yig.push(x);
    }
  }
  return en;
}

const r2 = v => Math.round(v * 100) / 100;
for (const kat of plan.katlar) {
  if (!kat.izgara) continue;
  const iz = kat.izgara, s = iz.boyut;
  const { kapilar, pencereler } = izgaraKenarlar(kat);
  // kapı önü yasak bölge (iki yanda 0,8 m derinlik, kenarlardan 0,2 m taşma)
  const yasak = new Set(); const D = Math.round(0.6 / s), P = Math.round(0.1 / s);
  for (const k of kapilar) for (let i = k.bas - P; i < k.bas + k.uz + P; i++) for (let j = -D; j < D; j++) {
    yasak.add(k.yon === 'y' ? `${i},${k.hat + j}` : `${k.hat + j},${i}`);
  }
  kat.odalar.forEach((o, oi) => {
    const sab = SABLON[o.tip]; o.mobilya = [];
    if (!sab) return;
    // Oda hücresi ya da odanın içindeki küçük delik (süpürgenin giremediği yer, ör. mobilya altı) — 4 yönde 4 hücre içinde oda var
    const odaMi = (x, z) => {
      const v = izgaraOda(iz, x, z); if (v === oi) return true; if (v >= 0) return false;
      return [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => { for (let k = 1; k <= 4; k++) if (izgaraOda(iz, x + dx * k, z + dz * k) === oi) return true; return false; });
    };
    const izin = odaMi; // kapı önü kontrolü parça parça yapılır
    const R = enBuyukDikdortgen(izin, iz.w, iz.h);
    if (!R.a) return;
    // 0,1 m duvar payı
    const rx = R.x * s + 0.05, rz = R.z * s + 0.05, rw = R.w * s - 0.1, rh = R.h * s - 0.1;
    const yatay = rw >= rh, U = yatay ? rw : rh, V = yatay ? rh : rw;
    // Uzun kenar boyunca, pencere olmayan duvarı "arka" (v=0) seç: pencere v=0 kenarındaysa çevir
    const pen = pencereler.filter(p => p.oda === o.id);
    const kenarPencere = (ters) => pen.some(p => yatay
      ? p.yon === 'y' && Math.abs(p.hat * s - (ters ? rz + rh : rz)) < 0.3
      : p.yon === 'd' && Math.abs(p.hat * s - (ters ? rx + rw : rx)) < 0.3);
    const ters = kenarPencere(false) && !kenarPencere(true);
    const atlanan = [];
    const konan = []; // [x0,z0,x1,z1] — halı dışındaki parçalar üst üste binmesin
    for (const [tip, u0, v0, rot] of sab(U, V)) {
      let [a, b] = OLCU[tip]; if (rot === 90) [a, b] = [b, a]; // a: u boyunca, b: v boyunca
      const ex = yatay ? a : b, ez = yatay ? b : a;
      // Önce şablondaki yer; sığmazsa (kapı önü vb.) karşı duvar, sonra uzun kenar boyunca 20 cm adımlarla kaydır
      const adaylar = [];
      for (const tr of [ters, !ters]) for (const du of [0, ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap(k => [k * 0.2, -k * 0.2])]) adaylar.push([tr, du]);
      let bulundu = null;
      for (const [tr, du] of adaylar) {
        const u = u0 + du, v = tr ? V - v0 : v0;
        const x = yatay ? rx + u : rx + v, z = yatay ? rz + v : rz + u;
        let tamam = true;
        for (let cx = Math.floor((x - ex / 2) / s); cx <= Math.floor((x + ex / 2 - 0.001) / s) && tamam; cx++)
          for (let cz = Math.floor((z - ez / 2) / s); cz <= Math.floor((z + ez / 2 - 0.001) / s); cz++)
            if (!odaMi(cx, cz) || (tip !== 'hali' && yasak.has(`${cx},${cz}`))) { tamam = false; break; }
        if (tamam && tip !== 'hali' && konan.some(([a0, b0, a1, b1]) => x - ex / 2 < a1 && x + ex / 2 > a0 && z - ez / 2 < b1 && z + ez / 2 > b0)) tamam = false;
        if (tamam) { bulundu = { x, z, tr }; break; }
      }
      if (!bulundu) { atlanan.push(tip); continue; }
      const { x, z, tr } = bulundu;
      if (tip !== 'hali') konan.push([x - ex / 2, z - ez / 2, x + ex / 2, z + ez / 2]);
      // yatağın başı arka (v=0) duvarda; çevrildiyse aci +180 (yastık karşı uçta)
      const aci = (yatay ? (rot === 90 ? 90 : 0) : (rot === 90 ? 0 : 90)) + (tr && /yatak/.test(tip) ? 180 : 0);
      o.mobilya.push({ tip, x: r2(x), z: r2(z), aci });
    }
    console.log(`${kat.ad} / ${o.ad}: ${o.mobilya.length} parça (${r2(U)}×${r2(V)} m alan)` + (atlanan.length ? ` — sığmayan: ${atlanan.join(', ')}` : '')
      + ` · pencere ${pen.length}`);
  });
}
fs.writeFileSync(cikti, JSON.stringify(plan));
console.log('yazıldı:', cikti);
