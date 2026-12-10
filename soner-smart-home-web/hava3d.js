// SONER SMART HOME — canlı hava: 3D evin arkasında gökyüzü (gece/gündüz/gün batımı), önünde yağmur / kar / sis / şimşek.
// Veri: Open-Meteo (ev paneli hava sayfasıyla aynı kaynak), 15 dk'da bir; internet yoksa hiçbir şey değişmez (eski koyu zemin kalır).
// Hafif: iki küçük 2D tuval (arka 15 fps, ön 30 fps), sekme/kutu görünmezken durur, "hareketi azalt" ayarında tek kare çizer.
// Deneme: sayfa adresine ?hava=kar|yagmur|firtina|sis|gece|acik|parcali|bulut|seher|aksam eklenir (gerçek veriyi geçersiz kılar).
// Cast kartında (/ssh/cast) hiçbir şey yapmaz (saydam zemin korunur).
const LAT = 40.9, LON = 29.3, YENILE_DK = 15;

// ---- saf mantık (Node testinde de çalışır) ----
const AD = { 0: 'Açık', 1: 'Çoğunlukla açık', 2: 'Parçalı bulutlu', 3: 'Kapalı', 45: 'Sisli', 48: 'Sisli', 51: 'Çise', 53: 'Çise', 55: 'Çise', 56: 'Dondurucu çise', 57: 'Dondurucu çise',
  61: 'Hafif yağmur', 63: 'Yağmur', 65: 'Şiddetli yağmur', 66: 'Dondurucu yağmur', 67: 'Dondurucu yağmur', 71: 'Hafif kar', 73: 'Kar yağıyor', 75: 'Yoğun kar', 77: 'Kar taneleri',
  80: 'Sağanak', 81: 'Sağanak', 82: 'Şiddetli sağanak', 85: 'Kar sağanağı', 86: 'Yoğun kar sağanağı', 95: 'Fırtına', 96: 'Dolu fırtınası', 99: 'Dolu fırtınası' };
const YOG = { 51: .3, 53: .3, 55: .35, 56: .3, 57: .35, 61: .4, 63: .7, 65: 1, 66: .5, 67: .9, 80: .5, 81: .8, 82: 1, 71: .4, 73: .7, 75: 1, 77: .4, 85: .5, 86: .9, 95: .8, 96: 1, 99: 1 };
export function wmoOzet(kod, bulut) {
  let tur = 'acik';
  if (kod === 2) tur = 'parcali'; else if (kod === 3) tur = 'bulutlu'; else if (kod === 45 || kod === 48) tur = 'sis';
  else if ((kod >= 51 && kod <= 67) || (kod >= 80 && kod <= 82)) tur = 'yagmur';
  else if ((kod >= 71 && kod <= 77) || kod === 85 || kod === 86) tur = 'kar';
  else if (kod >= 95) tur = 'firtina';
  const bt = { acik: .1, parcali: .45, bulutlu: .85, sis: .8, yagmur: .9, kar: .9, firtina: 1 }[tur];
  return { tur, yogunluk: YOG[kod] || 0, bulut: typeof bulut === 'number' ? Math.min(1, Math.max(bt * 0.6, bulut / 100)) : bt, ad: AD[kod] || 'Hava' };
}
// gün evresi: gece | seher | gunduz | aksam (güneş doğuş/batış zamanına göre, dakika cinsinden gün içi konum)
export function faz(dk, dogus, batis) {
  if (dogus == null || batis == null) return dk >= 420 && dk < 1020 ? 'gunduz' : 'gece';
  if (dk >= dogus - 30 && dk < dogus + 45) return 'seher';
  if (dk >= dogus + 45 && dk < batis - 45) return 'gunduz';
  if (dk >= batis - 45 && dk < batis + 30) return 'aksam';
  return 'gece';
}
export const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
export const karis = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
export const css = (c) => 'rgb(' + c.join(',') + ')';
const GOK = { gece: ['#050b16', '#12203a'], seher: ['#2b3a5c', '#c98a6a'], gunduz: ['#2a5d8f', '#6a9cc6'], aksam: ['#3a3f6b', '#e08a55'] };
const GRI = { // hava tonu (gündüz parlaklığında); faz karanlığı ile çarpılır
  parcali: ['#4a6b8a', '#8aa6bd'], bulutlu: ['#3d4a58', '#66798a'], sis: ['#6b7782', '#a3adb6'], yagmur: ['#2e3944', '#4d5e6c'], kar: ['#5b6b7a', '#a6b3be'], firtina: ['#1b212a', '#38424e'] };
const KOYU = { gece: .22, seher: .65, gunduz: 1, aksam: .6 };
const AGIRLIK = { acik: 0, parcali: .35, bulutlu: .7, sis: .8, yagmur: .85, kar: .85, firtina: .95 };
export function gokRenkleri(tur, fz) {
  const t = GOK[fz], g = GRI[tur]; if (!g) return t.map(hex);
  const k = KOYU[fz], w = AGIRLIK[tur];
  return [0, 1].map((i) => karis(hex(t[i]), hex(g[i]).map((v) => Math.round(v * k)), w));
}
export const etiketYazi = (derece, ozet, gunduz) => (ozet.tur === 'acik' ? (gunduz ? '☀️' : '🌙') : { parcali: '⛅', bulutlu: '☁️', sis: '🌫', yagmur: '🌧', kar: '❄️', firtina: '⛈' }[ozet.tur]) + ' ' + Math.round(derece) + '° · ' + ozet.ad;
export function ruzgarEgim(hizKmsa, yonDerece) {   // -1..1 (sağa eğim +)
  if (typeof hizKmsa !== 'number') return 0;
  return Math.min(1, hizKmsa / 40) * (typeof yonDerece === 'number' ? -Math.sin(yonDerece * Math.PI / 180) : .5);
}

// ---- tarayıcı katmanı ----
export class HavaKatmani {
  constructor(kap, ev, se = {}) {
    this.kap = kap; this.ev = ev; this.se = se;
    if (se.cast || typeof document === 'undefined') return;
    const p = new URLSearchParams(location.search); this.zorla = p.get('hava') || null; this.zorlaYog = Number(p.get('yog')) || null;
    this.arka = this._tuval('hava3d-arka', ev.tuval); this.on = this._tuval('hava3d-on', ev.katman);
    this.etiket = document.createElement('div'); this.etiket.className = 'hava3d-etiket';
    this.etiket.style.cssText = 'position:absolute;left:10px;bottom:10px;font:600 12px system-ui,sans-serif;color:#fff;background:rgba(15,23,32,.55);padding:4px 9px;border-radius:12px;pointer-events:none;z-index:2;display:none';
    kap.insertBefore(this.etiket, ev.katman);
    kap.style.background = '#0f1720';
    ev.seffaf && ev.seffaf();                      // 3D tuvalin zemini saydam: arkada gökyüzü görünür
    this.sade = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.veri = null; this.parc = []; this.stars = []; this.bulutlar = []; this.k = 0; this.sonT = 0; this.flas = 0; this.sonrakiSimsek = 0;
    new ResizeObserver(() => this._boyut()).observe(kap); this._boyut();
    document.addEventListener('visibilitychange', () => this._dongu());
    this._yukle(); this._ti = setInterval(() => this._yukle(), YENILE_DK * 60000); setInterval(() => this._kur(), 60000);
  }
  _tuval(sinif, once) {
    const c = document.createElement('canvas'); c.className = sinif; c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none';
    this.kap.insertBefore(c, once); return c;
  }
  _boyut() {
    const d = Math.min(window.devicePixelRatio || 1, 1.5), W = this.kap.clientWidth, H = this.kap.clientHeight;
    this.W = W; this.H = H; this.d = d;
    for (const c of [this.arka, this.on]) { c.width = Math.max(1, Math.round(W * d)); c.height = Math.max(1, Math.round(H * d)); }
    this._kur(); this._dongu();
  }
  async _yukle() {
    try {
      const u = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&timezone=Europe%2FIstanbul&forecast_days=1&current=temperature_2m,weather_code,is_day,wind_speed_10m,wind_direction_10m,cloud_cover&daily=sunrise,sunset`;
      let j = null; try { const s = JSON.parse(localStorage.getItem('hava3d') || 'null'); if (s && Date.now() - s.t < (YENILE_DK - 1) * 60000) j = s.j; } catch (e) {}
      if (!j) { const r = await fetch(u); if (!r.ok) throw new Error('hava ' + r.status); j = await r.json(); try { localStorage.setItem('hava3d', JSON.stringify({ t: Date.now(), j })); } catch (e) {} }
      this.veri = { c: j.current, dogus: this._dk(j.daily.sunrise[0]), batis: this._dk(j.daily.sunset[0]) };
      this._kur();
    } catch (e) { /* internet yok: eski görünüm kalır */ }
  }
  _dk(s) { return Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16)); }
  // Şu anki durumu (gerçek ya da ?hava= ile zorlanan) hesapla, gökyüzünü ve parçacıkları kur
  _kur() {
    if (!this.W) return;
    const simdi = new Date(Date.now() + 3 * 3600000), dk = simdi.getUTCHours() * 60 + simdi.getUTCMinutes();
    let kod = 0, bulut, derece = 0, ruzgar = 0, fz = null, dogus = this.veri && this.veri.dogus, batis = this.veri && this.veri.batis;
    if (this.veri) { const c = this.veri.c; kod = c.weather_code; bulut = c.cloud_cover; derece = c.temperature_2m; ruzgar = ruzgarEgim(c.wind_speed_10m, c.wind_direction_10m); }
    if (this.zorla) {
      const Z = { kar: 73, yagmur: 63, firtina: 95, sis: 45, bulut: 3, parcali: 2, acik: 0, gece: 0, seher: 0, aksam: 0 };
      if (!(this.zorla in Z)) return; kod = Z[this.zorla]; bulut = undefined; derece = derece || 4; ruzgar = ruzgar || .25;
      if (this.zorla === 'gece') fz = 'gece'; else if (this.zorla === 'seher') fz = 'seher'; else if (this.zorla === 'aksam') fz = 'aksam'; else fz = 'gunduz';
    } else if (!this.veri) return;
    const oz = wmoOzet(kod, bulut); if (this.zorlaYog) oz.yogunluk = this.zorlaYog;
    if (!oz.yogunluk && (oz.tur === 'yagmur' || oz.tur === 'kar' || oz.tur === 'firtina')) oz.yogunluk = .6;
    fz = fz || faz(dk, dogus, batis);
    const [ust, alt] = gokRenkleri(oz.tur, fz);
    this.kap.style.background = `linear-gradient(180deg, ${css(ust)} 0%, ${css(alt)} 100%)`;
    this.oz = oz; this.fz = fz; this.ruzgar = ruzgar; this.dakika = dk; this.dogus = dogus; this.batis = batis;
    this.etiket.textContent = etiketYazi(derece, oz, fz !== 'gece'); this.etiket.style.display = '';
    const n = (oz.tur === 'yagmur' || oz.tur === 'firtina') ? Math.round(40 + 130 * oz.yogunluk) : oz.tur === 'kar' ? Math.round(40 + 110 * oz.yogunluk) : 0;
    this.parc = Array.from({ length: n }, () => this._parca());
    this.stars = fz === 'gece' && oz.bulut < .75 ? Array.from({ length: Math.round(70 * (1 - oz.bulut)) }, () => ({ x: Math.random(), y: Math.random() * .6, r: .5 + Math.random() * 1.2, f: Math.random() * 6.28 })) : [];
    const bn = oz.tur === 'acik' ? 0 : Math.round(2 + 5 * oz.bulut);
    this.bulutlar = Array.from({ length: bn }, () => ({ x: Math.random() * 1.4 - .2, y: .04 + Math.random() * .35, w: .25 + Math.random() * .3, h: .06 + Math.random() * .07, v: .004 + Math.random() * .008, a: .25 + .35 * oz.bulut }));
    this._dongu(); this._ciz(0, true);
  }
  _parca() { return { x: Math.random(), y: Math.random(), h: .7 + Math.random() * .6, s: Math.random() * 6.28, r: 1 + Math.random() * 2.2 }; }
  _dongu() {
    const calis = this.oz && !this.sade && !document.hidden && this.W > 0;
    if (calis && !this._raf) { this.sonT = performance.now(); this._raf = requestAnimationFrame((t) => this._kare(t)); }
    if (!calis && this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
  }
  _kare(t) {
    this._raf = 0; if (!this.oz || document.hidden) return;
    const dt = Math.min(0.1, (t - this.sonT) / 1000); if (dt >= 1 / 31 || !this.sonT) { this.sonT = t; if (this.W > 0) this._ciz(dt || 1 / 30, false); }
    this._raf = requestAnimationFrame((x) => this._kare(x));
  }
  _ciz(dt, tek) {
    const oz = this.oz, W = this.W, H = this.H, d = this.d, g = this.on.getContext('2d'); if (!oz) return;
    this.k++;
    // ---- ön: yağış + şimşek ----
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    if (oz.tur === 'yagmur' || oz.tur === 'firtina') {
      const egim = (this.ruzgar || 0) * .35 + (oz.tur === 'firtina' ? .12 : .04);
      g.strokeStyle = 'rgba(190,212,238,.5)'; g.lineWidth = 1; g.beginPath();
      for (const p of this.parc) {
        p.y += (dt * 900 * p.h) / H; p.x += (dt * 900 * p.h * egim) / W;
        if (p.y > 1) { p.y = -0.05; p.x = Math.random(); } if (p.x > 1.05) p.x = -0.05; if (p.x < -0.05) p.x = 1.05;
        const x = p.x * W, y = p.y * H, l = 12 + 10 * p.h; g.moveTo(x, y); g.lineTo(x - l * egim, y - l);
      }
      g.stroke();
    } else if (oz.tur === 'kar') {
      g.fillStyle = 'rgba(255,255,255,.88)';
      for (const p of this.parc) {
        p.y += (dt * 55 * p.h) / H; p.s += dt * 1.3; p.x += (dt * (Math.sin(p.s) * 14 + (this.ruzgar || 0) * 45)) / W;
        if (p.y > 1.02) { p.y = -0.02; p.x = Math.random(); } if (p.x > 1.03) p.x = -0.03; if (p.x < -0.03) p.x = 1.03;
        g.beginPath(); g.arc(p.x * W, p.y * H, p.r, 0, 6.2832); g.fill();
      }
    }
    if (oz.tur === 'firtina') {
      const simdi = performance.now();
      if (!this.sonrakiSimsek) this.sonrakiSimsek = simdi + 4000 + Math.random() * 8000;
      if (simdi > this.sonrakiSimsek) { this.flas = 1; this.sonrakiSimsek = simdi + 5000 + Math.random() * 11000; }
      if (this.flas > 0) { g.fillStyle = 'rgba(235,240,255,' + (this.flas * .35).toFixed(3) + ')'; g.fillRect(0, 0, W, H); this.flas = Math.max(0, this.flas - dt * 6); }
    }
    if (oz.tur === 'sis') { const y = g.createLinearGradient(0, H * .35, 0, H); y.addColorStop(0, 'rgba(210,218,225,0)'); y.addColorStop(1, 'rgba(210,218,225,.28)'); g.fillStyle = y; g.fillRect(0, H * .35, W, H * .65); }
    // ---- arka: güneş/ay, yıldız, bulut (15 fps) ----
    if (tek || this.k % 2 === 0) {
      const a = this.arka.getContext('2d'); a.setTransform(d, 0, 0, d, 0, 0); a.clearRect(0, 0, W, H);
      const t = performance.now() / 1000;
      if (this.fz === 'gece') {
        for (const s of this.stars) { a.fillStyle = 'rgba(255,255,255,' + (0.45 + 0.4 * Math.sin(t * 1.5 + s.f)).toFixed(2) + ')'; a.beginPath(); a.arc(s.x * W, s.y * H, s.r, 0, 6.2832); a.fill(); }
        if (oz.bulut < .8) { const mx = W * .82, my = H * .13, mr = Math.min(W, H) * .045, gl = a.createRadialGradient(mx, my, mr * .5, mx, my, mr * 3.2);
          gl.addColorStop(0, 'rgba(230,236,255,.35)'); gl.addColorStop(1, 'rgba(230,236,255,0)'); a.fillStyle = gl; a.fillRect(mx - mr * 4, my - mr * 4, mr * 8, mr * 8);
          a.fillStyle = 'rgba(244,246,255,' + (1 - oz.bulut * .7).toFixed(2) + ')'; a.beginPath(); a.arc(mx, my, mr, 0, 6.2832); a.fill(); }
      } else if (oz.bulut < .8 && oz.tur !== 'sis') {
        const aralik = Math.max(60, (this.batis || 1080) - (this.dogus || 420)), f = Math.min(1, Math.max(0, ((this.dakika || 720) - (this.dogus || 420)) / aralik));
        const sx = W * (.12 + .76 * f), sy = H * (.22 - .12 * Math.sin(f * Math.PI)), sr = Math.min(W, H) * .05;
        const gl = a.createRadialGradient(sx, sy, sr * .4, sx, sy, sr * 5);
        const sicak = this.fz === 'gunduz' ? '255,236,170' : '255,170,100';
        gl.addColorStop(0, 'rgba(' + sicak + ',' + (.55 * (1 - oz.bulut)).toFixed(2) + ')'); gl.addColorStop(1, 'rgba(' + sicak + ',0)'); a.fillStyle = gl; a.fillRect(sx - sr * 5, sy - sr * 5, sr * 10, sr * 10);
        a.fillStyle = 'rgba(' + sicak + ',' + (.95 * (1 - oz.bulut * .8)).toFixed(2) + ')'; a.beginPath(); a.arc(sx, sy, sr, 0, 6.2832); a.fill();
      }
      for (const b of this.bulutlar) {
        b.x += b.v * (tek ? 0 : 2 * dt) * (1 + (this.ruzgar || 0)); if (b.x > 1.25) b.x = -b.w;
        const cx = (b.x + b.w / 2) * W, cy = b.y * H, rx = b.w * W / 2, ry = b.h * H;
        const gr = a.createRadialGradient(cx, cy, 0, cx, cy, rx);
        const ton = this.fz === 'gece' ? '120,135,160' : this.fz === 'gunduz' ? '235,240,245' : '240,200,180';
        gr.addColorStop(0, 'rgba(' + ton + ',' + b.a.toFixed(2) + ')'); gr.addColorStop(1, 'rgba(' + ton + ',0)');
        a.save(); a.translate(cx, cy); a.scale(1, ry / rx); a.translate(-cx, -cy); a.fillStyle = gr; a.beginPath(); a.arc(cx, cy, rx, 0, 6.2832); a.fill(); a.restore();
      }
    }
  }
}
