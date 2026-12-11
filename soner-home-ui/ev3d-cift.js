// SONER SMART HOME — iki katlı 3D ev çizici (salt okunur).
// Çekirdek (geometri, duvar, pencere, mobilya, matris) mevcut ev3d.js'in KOPYASIDIR (ev3d-cekirdek.js); orijinal dosya değişmedi.
// Bu sınıf iki katı üst üste gösterir; döndürme, eğme, yakınlaştırma, oda seçimi, canlı durum renkleri.
import { perspektif, bakis, carp, kutu, hex, fark, capraz, birim, katGeometri, izgaraOda } from './ev3d-cekirdek.js';

const VS = `attribute vec3 p; attribute vec3 n; attribute vec3 c; uniform mat4 m; varying vec3 v;
void main(){ float l = 0.5 + 0.5 * max(dot(n, normalize(vec3(0.35, 1.0, 0.55))), 0.0) + 0.08 * max(dot(n, normalize(vec3(-0.6, 0.2, -0.4))), 0.0);
 v = c * l; gl_Position = m * vec4(p, 1.0); }`;
const FS = `precision mediump float; varying vec3 v; void main(){ gl_FragColor = vec4(v, 1.0); }`;
const SIMGE = { isik: '💡', anahtar: '🔘', priz: '🔌', perde: '↕', kamera: '📷', kontak: '🚪', hareket: '🏃', iklim: '🌡', sensor: '📟', kumanda: '🎛' };

export class EvCift {
  /** kap: div. plan: plan.json (+ isteğe bağlı plan.balkon). se: {odayaDokun(planOdaId), etiket(oda)->metin, tiklanabilir(odaId)->bool} */
  constructor(kap, plan, se = {}) {
    this.kap = kap; this.plan = plan; this.se = se;
    this.duvarH = 1.3; this.aralik = 5.0; this.goster = 'ikisi';
    this.cihazlar = []; this.odaCihaz = []; this.isikli = new Set(); this.cevrimdisi = new Set();
    this.kam = { hedef: [3.6, 2, 5], uzak: 30, yaw: 0.6, pitch: 0.55 };
    this.anim = null; this._raf = 0; this.etiketler = []; this.ikonlar = new Map();

    kap.classList.add('ev3d');
    this.tuval = document.createElement('canvas');
    this.katman = document.createElement('div'); this.katman.className = 'ev3d-katman';
    kap.append(this.tuval, this.katman);
    const gl = this.tuval.getContext('webgl', { antialias: true }) || this.tuval.getContext('experimental-webgl');
    if (!gl) throw new Error('Bu tarayıcı 3D (WebGL) desteklemiyor');
    this.gl = gl;
    const derle = (tur, kod) => { const s = gl.createShader(tur); gl.shaderSource(s, kod); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, derle(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, derle(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    this.pr = pr; this.uM = gl.getUniformLocation(pr, 'm');
    this.aP = gl.getAttribLocation(pr, 'p'); this.aN = gl.getAttribLocation(pr, 'n'); this.aC = gl.getAttribLocation(pr, 'c');
    this.bP = gl.createBuffer(); this.bN = gl.createBuffer(); this.bC = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST); gl.clearColor(0.035, 0.05, 0.14, 1);

    this._olaylar();
    new ResizeObserver(() => this._boyut()).observe(kap);
    this._boyut();
    this._kur();
    this.genel(true);
  }

  /** Görünen katlar [{kat, y}] — plan.katlar sırası üstten alta; en alttaki y=0. */
  get katlar() {
    const t = this.plan.katlar, n = t.length;
    return t.map((kat, i) => ({ kat, y: (n - 1 - i) * this.aralik }))
      .filter(k => this.goster === 'ikisi' || k.kat.id === this.goster);
  }

  katGoster(g) { this.goster = g; this._kur(); this.genel(); }

  /** cihazlar: [{id, oda(plan oda id), x, z, h, tur, durum, cevrimici, ad}] */
  // ek: {isikli:[planOdaId], kopuk:[planOdaId]} — modelde konumu olmayan cihazların odaları da zeminde işaretlensin
  cihazlariAyarla(liste, ek = {}) {
    this.cihazlar = liste;
    const isikli = new Set([...liste.filter(c => c.tur === 'isik' && c.durum === 'aktif' && c.cevrimici).map(c => c.oda), ...(ek.isikli || [])]);
    const kopuk = new Set([...liste.filter(c => !c.cevrimici).map(c => c.oda), ...(ek.kopuk || [])]);
    const ayni = (a, b) => a.size === b.size && [...a].every(x => b.has(x));
    const degisti = !ayni(isikli, this.isikli) || !ayni(kopuk, this.cevrimdisi);
    this.isikli = isikli; this.cevrimdisi = kopuk;
    if (degisti) { this._geometri(); this._rozetler(); }
    this._ikonlar();
  }

  _kur() { this._geometri(); this._etiketler(); this._ikonlar(); this._rozetler(); this._gruplar(); }

  /** Konumu (koordinatı) olmayan ama odası kesin bilinen cihazlar: oda etiketinin altında küçük simge grubu. Tahmini koordinat verilmez. */
  odaCihazlari(liste) { this.odaCihaz = liste; this._gruplar(); }
  _gruplar() {
    this.etiketler = this.etiketler.filter(x => { if (x.grup) { x.e.remove(); return false; } return true; });
    for (const { kat, y } of this.katlar) for (const o of kat.odalar) {
      const l = this.odaCihaz.filter(c => c.oda === o.id); if (!l.length) continue;
      const e = document.createElement('span'); e.className = 'ev3d-grup';
      for (const c of l) {
        const i = document.createElement('span'); const uyari = (c.tur === 'kontak' || c.tur === 'hareket') && c.durum === 'aktif';
        i.className = ['ev3d-ikon', 'kucuk', c.durum === 'aktif' && !uyari && 'acik', uyari && 'uyari', !c.cevrimici && 'kopuk'].filter(Boolean).join(' ');
        i.title = c.ad + ' — odası belli, tam konumu belli değil' + (c.cevrimici ? '' : ' (çevrimdışı)'); i.textContent = SIMGE[c.tur] || '•'; e.append(i);
      }
      this.katman.append(e);
      const m = o.merkez || [o.x + o.en / 2, o.z + o.boy / 2];
      this.etiketler.push({ e, p: [m[0], y + 0.05, m[1]], grup: true });
    }
    this._iste();
  }
  _rozetler() { for (const x of this.etiketler) if (x.oda) x.e.classList.toggle('kopuk', this.cevrimdisi.has(x.oda)); }

  _geometri() {
    const d = { p: [], n: [], c: [] };
    let minX = 1e9, minZ = 1e9, maxX = -1e9, maxZ = -1e9;
    const sec = { isikli: this.isikli, cevrimdisi: this.cevrimdisi };
    for (const { kat, y } of this.katlar) {
      const { d: g, sinir } = katGeometri(kat, { duvarH: this.duvarH, isikliOdalar: sec });
      for (let i = 1; i < g.p.length; i += 3) g.p[i] += y;
      for (const v of g.p) d.p.push(v); for (const v of g.n) d.n.push(v); for (const v of g.c) d.c.push(v);
      minX = Math.min(minX, sinir.minX); minZ = Math.min(minZ, sinir.minZ); maxX = Math.max(maxX, sinir.maxX); maxZ = Math.max(maxZ, sinir.maxZ);
      if (kat.id === this.plan.balkonKat && this.plan.balkon) { // üst kata bağlı balkon (korkuluklu)
        const b = this.plan.balkon, h = hex('#98a198'), r = hex('#ece7df'), t = 0.08;
        kutu(d, b.x, y - 0.01, b.z, b.x + b.en, y + 0.03, b.z + b.boy, h);
        kutu(d, b.x + b.en - t, y, b.z, b.x + b.en, y + 1.0, b.z + b.boy, r); // dış korkuluk
        kutu(d, b.x, y, b.z, b.x + b.en, y + 1.0, b.z + t, r); kutu(d, b.x, y, b.z + b.boy - t, b.x + b.en, y + 1.0, b.z + b.boy, r);
        maxX = Math.max(maxX, b.x + b.en);
      }
    }
    this.sinir = { minX, minZ, maxX, maxZ };
    const gl = this.gl;
    for (const [buf, arr] of [[this.bP, d.p], [this.bN, d.n], [this.bC, d.c]]) { gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW); }
    this.say = d.p.length / 3;
    this._iste();
  }

  _etiketler() {
    this.katman.querySelectorAll('.ev3d-oda,.ev3d-kat,.ev3d-grup').forEach(e => e.remove());
    this.etiketler = [];
    for (const { kat, y } of this.katlar) {
      const k = document.createElement('div'); k.className = 'ev3d-kat'; k.textContent = kat.ad.toLocaleUpperCase('tr-TR');
      this.katman.append(k); this.etiketler.push({ e: k, p: [this.sinir.minX - 0.2, y, this.sinir.minZ - 0.2] });
      for (const o of kat.odalar) {
        const e = document.createElement('button'); e.type = 'button'; e.className = 'ev3d-oda'; e.textContent = this.se.etiket ? this.se.etiket(o) : o.ad;
        if (this.se.tiklanabilir && !this.se.tiklanabilir(o.id)) e.classList.add('sade');
        e.addEventListener('click', () => this.odayaGit(o.id));
        this.katman.append(e);
        const m = o.merkez || [o.x + o.en / 2, o.z + o.boy / 2];
        this.etiketler.push({ e, p: [m[0], y + 0.05, m[1]], oda: o.id });
      }
    }
    if (this.plan.balkon && this.katlar.some(k => k.kat.id === this.plan.balkonKat)) {
      const b = this.plan.balkon, y = this.katlar.find(k => k.kat.id === this.plan.balkonKat).y;
      const e = document.createElement('div'); e.className = 'ev3d-oda sade'; e.textContent = 'Balkon'; this.katman.append(e);
      this.etiketler.push({ e, p: [b.x + b.en / 2, y + 0.05, b.z + b.boy / 2] });
    }
  }

  _ikonlar() {
    const yOf = new Map(); const odaKat = new Map();
    for (const { kat, y } of this.katlar) for (const o of kat.odalar) { yOf.set(o.id, y); odaKat.set(o.id, kat.id); }
    const gorunen = this.cihazlar.filter(c => yOf.has(c.oda));
    for (const [id, x] of this.ikonlar) if (!gorunen.some(c => c.id === id)) { x.e.remove(); this.ikonlar.delete(id); }
    for (const c of gorunen) {
      let x = this.ikonlar.get(c.id);
      if (!x) { const e = document.createElement('span'); this.katman.append(e); x = { e }; this.ikonlar.set(c.id, x); }
      x.p = [c.x, yOf.get(c.oda) + (c.h ?? 1.0), c.z];
      const uyari = (c.tur === 'kontak' || c.tur === 'hareket') && c.durum === 'aktif';
      x.e.className = ['ev3d-ikon', 'tur-' + c.tur, c.durum === 'aktif' && !uyari && 'acik', uyari && 'uyari', !c.cevrimici && 'kopuk'].filter(Boolean).join(' ');
      x.e.title = c.ad + (c.cevrimici ? '' : ' (çevrimdışı)');
      x.e.textContent = SIMGE[c.tur] || '•';
    }
    this._iste();
  }

  // --- kamera
  _goz() { const k = this.kam, cp = Math.cos(k.pitch); return [k.hedef[0] + k.uzak * cp * Math.sin(k.yaw), k.hedef[1] + k.uzak * Math.sin(k.pitch), k.hedef[2] + k.uzak * cp * Math.cos(k.yaw)]; }
  _git(son0, anlik) {
    const son = { ...this.kam, ...son0 };
    if (anlik) { this.kam = son; this.anim = null; this._iste(); return; }
    let dy = son.yaw - this.kam.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); son.yaw = this.kam.yaw + dy;
    this.anim = { bas: { ...this.kam, hedef: [...this.kam.hedef] }, son, t0: performance.now(), sure: 650 }; this._iste();
  }
  _matris() { return carp(perspektif(0.8, this.tuval.width / this.tuval.height, 0.1, 300), bakis(this._goz(), this.kam.hedef)); }

  /** Tüm görünen katları ekrana sığdır (kat köşeleri + balkon). */
  _sigdir(yaw, pitch) {
    const W = this.kap.clientWidth, H = this.kap.clientHeight;
    if (W < 60 || H < 60 || !this.sinir) return null;
    const pay = 24, alan = { x0: pay, x1: W - pay, y0: pay + 20, y1: H - pay };
    const pts = []; const s = this.sinir;
    for (const { y } of this.katlar) for (const x of [s.minX, s.maxX]) for (const z of [s.minZ, s.maxZ]) for (const yy of [y - 0.1, y + this.duvarH]) pts.push([x, yy, z]);
    const kutuHesap = km => {
      const eski = this.kam; this.kam = km; const M = this._matris(); this.kam = eski;
      let a = [1e9, 1e9, -1e9, -1e9];
      for (const p of pts) {
        const x = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15];
        if (w <= 0.05) return null;
        const sx = (x / w + 1) / 2 * W, sy = (1 - y / w) / 2 * H;
        a = [Math.min(a[0], sx), Math.min(a[1], sy), Math.max(a[2], sx), Math.max(a[3], sy)];
      }
      return a;
    };
    const ustY = Math.max(...this.katlar.map(k => k.y));
    const km = { hedef: [(s.minX + s.maxX) / 2, ustY / 2, (s.minZ + s.maxZ) / 2], uzak: 30, yaw, pitch };
    for (let tur = 0; tur < 5; tur++) {
      let lo = 3, hi = 150;
      for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2, b = kutuHesap({ ...km, uzak: m }); if (b && b[2] - b[0] <= alan.x1 - alan.x0 && b[3] - b[1] <= alan.y1 - alan.y0) hi = m; else lo = m; }
      km.uzak = hi;
      const b0 = kutuHesap(km); if (!b0) break;
      const dx = (alan.x0 + alan.x1) / 2 - (b0[0] + b0[2]) / 2, dy = (alan.y0 + alan.y1) / 2 - (b0[1] + b0[3]) / 2;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) break;
      const e = 0.1, sy = Math.sin(yaw), cy = Math.cos(yaw), u1 = [cy, 0, -sy], u2 = [sy, 0, cy], u3 = [0, 1, 0];
      const kay = u => { const b = kutuHesap({ ...km, hedef: km.hedef.map((v, i) => v + u[i] * e) }); if (!b) return null; return [((b[0] + b[2]) / 2 - (b0[0] + b0[2]) / 2) / e, ((b[1] + b[3]) / 2 - (b0[1] + b0[3]) / 2) / e]; };
      const j1 = kay(u1), j3 = kay(u3); if (!j1 || !j3) break;
      const det = j1[0] * j3[1] - j3[0] * j1[1]; if (Math.abs(det) < 1e-6) break;
      const a = (dx * j3[1] - j3[0] * dy) / det, c = (j1[0] * dy - dx * j1[1]) / det;
      km.hedef = km.hedef.map((v, i) => v + u1[i] * a + u3[i] * c);
    }
    return km;
  }
  genel(anlik = false) { this.gorunumAd = 'genel'; const k = this._sigdir(0.6, 0.55); if (k) this._git(k, anlik); }
  ustten(anlik = false) { this.gorunumAd = 'ustten'; const k = this._sigdir(0, 1.5); if (k) this._git(k, anlik); }
  _yenidenSigdir() { if (this.gorunumAd === 'genel') this.genel(true); else if (this.gorunumAd === 'ustten') this.ustten(true); }

  odayaGit(id) {
    for (const { kat, y } of this.katlar) {
      const o = kat.odalar.find(x => x.id === id); if (!o) continue;
      this.gorunumAd = null;
      const m = o.merkez || [o.x + o.en / 2, o.z + o.boy / 2];
      this._git({ hedef: [m[0], y, m[1]], uzak: Math.max(o.en, o.boy) * 1.4 + 4, pitch: 0.7 });
      this.se.odayaDokun && this.se.odayaDokun(id);
      return;
    }
  }

  _iste() { if (!this._raf) this._raf = requestAnimationFrame(() => { this._raf = 0; this._ciz(); }); }
  _ciz() {
    if (this.anim) {
      const a = this.anim, t = Math.min((performance.now() - a.t0) / a.sure, 1), e = 1 - Math.pow(1 - t, 3), L = (x, y) => x + (y - x) * e;
      this.kam = { hedef: a.bas.hedef.map((v, i) => L(v, a.son.hedef[i])), uzak: L(a.bas.uzak, a.son.uzak), yaw: L(a.bas.yaw, a.son.yaw), pitch: L(a.bas.pitch, a.son.pitch) };
      if (t < 1) this._iste(); else this.anim = null;
    }
    const gl = this.gl, M = this._matris();
    gl.viewport(0, 0, this.tuval.width, this.tuval.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.pr); gl.uniformMatrix4fv(this.uM, false, new Float32Array(M));
    for (const [b, a] of [[this.bP, this.aP], [this.bN, this.aN], [this.bC, this.aC]]) { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 0, 0); }
    gl.drawArrays(gl.TRIANGLES, 0, this.say);
    const W = this.kap.clientWidth, H = this.kap.clientHeight;
    const yer = (e, p) => {
      const x = M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], y = M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], w = M[3] * p[0] + M[7] * p[1] + M[11] * p[2] + M[15];
      if (w <= 0.01) { e.style.display = 'none'; return; }
      e.style.display = '';
      e.style.transform = `translate(${((x / w + 1) / 2 * W).toFixed(1)}px, ${((1 - y / w) / 2 * H).toFixed(1)}px) translate(-50%, -50%)`;
      e.style.zIndex = String(1000 - Math.round(w * 10));
    };
    for (const x of this.etiketler) yer(x.e, x.p);
    for (const x of this.ikonlar.values()) yer(x.e, x.p);
    this.katman.classList.toggle('uzak', this.kam.uzak > 28);
  }
  _boyut() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.tuval.width = Math.max(1, Math.round(this.kap.clientWidth * dpr)); this.tuval.height = Math.max(1, Math.round(this.kap.clientHeight * dpr));
    const b = this.kap.clientWidth + 'x' + this.kap.clientHeight;
    if (b !== this._sonBoy) { this._sonBoy = b; this._yenidenSigdir(); }
    this._iste();
  }

  /** Ekran noktasından görünen katların zemin düzlemlerine ışın; en yakın isabet {oda, kat}. */
  _odaBul(sx, sy) {
    const goz = this._goz(), f = birim(fark(this.kam.hedef, goz)), r = birim(capraz(f, [0, 1, 0])), u = capraz(r, f);
    const W = this.kap.clientWidth, H = this.kap.clientHeight, tn = Math.tan(0.4);
    const nx = (sx / W) * 2 - 1, ny = 1 - (sy / H) * 2;
    const yon = birim([0, 1, 2].map(i => f[i] + r[i] * nx * tn * (W / H) + u[i] * ny * tn));
    if (yon[1] >= -1e-4) return null;
    let en = null;
    for (const { kat, y } of this.katlar) {
      const yy = y + 0.03; if (goz[1] <= yy) continue;
      const t = (yy - goz[1]) / yon[1], x = goz[0] + yon[0] * t, z = goz[2] + yon[2] * t, iz = kat.izgara;
      const oda = iz ? kat.odalar[izgaraOda(iz, Math.floor(x / iz.boyut), Math.floor(z / iz.boyut))] : kat.odalar.find(o => x >= o.x && x <= o.x + o.en && z >= o.z && z <= o.z + o.boy);
      if (oda && (!en || t < en.t)) en = { t, oda };
    }
    return en ? en.oda : null;
  }

  _olaylar() {
    const el = this.tuval, isaret = new Map(); let bas = null, onceki = null;
    el.style.touchAction = 'none';
    const iki = () => { const [a, b] = [...isaret.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
    const kaydir = (dx, dy) => { const k = this.kam, s = k.uzak * 0.0016, sy = Math.sin(k.yaw), cy = Math.cos(k.yaw); k.hedef = [k.hedef[0] - cy * dx * s - sy * dy * s, k.hedef[1], k.hedef[2] + sy * dx * s - cy * dy * s]; };
    el.addEventListener('pointerdown', e => {
      el.setPointerCapture(e.pointerId); isaret.set(e.pointerId, { x: e.clientX, y: e.clientY }); this.anim = null;
      if (isaret.size === 1) bas = { x: e.clientX, y: e.clientY, t: performance.now(), dugme: e.button, shift: e.shiftKey }; else { bas = null; onceki = iki(); }
    });
    el.addEventListener('pointermove', e => {
      const p = isaret.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (isaret.size === 2) { const s = iki(); this.gorunumAd = null; if (onceki) { this.kam.uzak = Math.min(Math.max(this.kam.uzak * onceki.d / Math.max(s.d, 1), 4), 120); kaydir(s.mx - onceki.mx, s.my - onceki.my); } onceki = s; }
      else if (bas && (bas.dugme === 2 || bas.shift)) { this.gorunumAd = null; kaydir(dx, dy); }
      else { if (Math.abs(dx) + Math.abs(dy) > 0) this.gorunumAd = null; this.kam.yaw -= dx * 0.008; this.kam.pitch = Math.min(Math.max(this.kam.pitch + dy * 0.006, 0.12), 1.55); }
      this._iste();
    });
    const bitir = e => {
      const p = isaret.get(e.pointerId);
      if (p && bas && isaret.size === 1 && Math.hypot(p.x - bas.x, p.y - bas.y) < 8 && performance.now() - bas.t < 450) {
        const r = el.getBoundingClientRect(), o = this._odaBul(e.clientX - r.left, e.clientY - r.top);
        if (o) this.odayaGit(o.id);
      }
      isaret.delete(e.pointerId); if (isaret.size < 2) onceki = null; if (isaret.size === 0) bas = null;
    };
    el.addEventListener('pointerup', bitir);
    el.addEventListener('pointercancel', e => { isaret.delete(e.pointerId); bas = null; onceki = null; });
    el.addEventListener('contextmenu', e => e.preventDefault());
    el.addEventListener('wheel', e => { e.preventDefault(); this.anim = null; this.gorunumAd = null; this.kam.uzak = Math.min(Math.max(this.kam.uzak * Math.exp(e.deltaY * 0.0012), 4), 120); this._iste(); }, { passive: false });
  }

  /** Düğmelerle yakınlaştırma / eğme / dönüş. */
  yakinlastir(c) { this.anim = null; this.gorunumAd = null; this.kam.uzak = Math.min(Math.max(this.kam.uzak * c, 4), 120); this._iste(); }
  egim(d) { this.anim = null; this.gorunumAd = null; this.kam.pitch = Math.min(Math.max(this.kam.pitch + d, 0.12), 1.55); this._iste(); }
  don(d) { this.anim = null; this.gorunumAd = null; this.kam.yaw += d; this._iste(); }
}
