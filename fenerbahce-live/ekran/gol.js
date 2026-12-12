// FENERBAHÇE CANLI — gol animasyonu (yayın tarzı): perspektifli kale, fizikli file, gerçekçi top, konfeti, skor bandı.
// Klasik betik (ES5), bağımlılık yok. Canvas yoksa (test ortamı) yalnız yazı katmanı çalışır.
(function () {
  'use strict';

  var previousId = null;
  var initialized = false;
  var playing = false;
  var played = Object.create(null);
  var SURE = 9000;

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.setAttribute('class', cls);
    if (text !== null && text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function buyuk(s) {
    s = String(s || '');
    try { return s.toLocaleUpperCase('tr-TR'); } catch (e) { return s.toUpperCase(); }
  }

  var CSS = '' +
    '.fb-gol-overlay{position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483647;pointer-events:none;opacity:0;animation:fb-in .35s ease-out forwards;overflow:hidden;font-family:"Arial Black",Impact,"Segoe UI",system-ui,sans-serif;color:#fff}' +
    '.fb-gol-overlay.fb-gol-out{animation:fb-out .6s ease-in forwards}' +
    '.fb-cv{position:absolute;left:0;top:0;width:100%;height:100%;background:radial-gradient(ellipse at 50% 45%,#12306f 0%,#081634 55%,#040a1c 100%)}' +
    '.fb-ttl{position:absolute;left:0;right:0;top:4vh;text-align:center;font-size:15vw;font-size:min(16vw,23vh);line-height:1.05;font-weight:900;font-style:italic;letter-spacing:.03em;opacity:0;transform:scale(2.6);animation:fb-pop .75s 1.05s cubic-bezier(.2,1.25,.4,1) forwards}' +
    '.fb-ttl span{display:inline-block;padding:0 .08em;color:#FFD400;background:linear-gradient(100deg,rgba(255,255,255,0) 35%,rgba(255,255,255,.95) 50%,rgba(255,255,255,0) 65%) 130% 0/300% 100% no-repeat,linear-gradient(180deg,#fff7b8 0%,#FFD400 48%,#E0A800 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;filter:drop-shadow(0 .05em 0 #6b4e00) drop-shadow(0 0 .22em rgba(255,212,0,.55));animation:fb-shine 1.1s 2.1s ease-in-out forwards}' +
    '.fb-lt{position:absolute;left:50%;bottom:8vh;width:88vw;max-width:1180px;margin-left:-44vw;opacity:0;transform:translateY(40px);animation:fb-lt .65s 1.7s cubic-bezier(.2,.9,.3,1) forwards}' +
    '@media (min-width:1340px){.fb-lt{margin-left:-590px}}' +
    '.fb-bar{display:flex;align-items:stretch;background:linear-gradient(90deg,#081634,#0F2352 50%,#081634);border-top:.4vh solid #FFD400;border-bottom:.4vh solid #FFD400;box-shadow:0 1.2vh 4vh rgba(0,0,0,.55)}' +
    '.fb-tm{flex:1;display:flex;align-items:center;padding:1.6vh 2vw;font-size:3.4vw;font-size:min(3.4vw,4.6vh);font-weight:900;letter-spacing:.04em;white-space:nowrap}' +
    '.fb-tm.ev{justify-content:flex-end;text-align:right}' +
    '.fb-tm.fb{color:#FFD400}' +
    '.fb-sc{display:flex;align-items:center;padding:0 1.6vw;background:#FFD400;color:#0A1A3F;font-size:5.4vw;font-size:min(5.4vw,7.4vh);font-weight:900}' +
    '.fb-sc i{font-style:normal;opacity:.5;padding:0 .35em}' +
    '.fb-pl{margin-top:1.4vh;text-align:center;font-size:2.6vw;font-size:min(2.6vw,3.4vh);font-weight:800;letter-spacing:.12em}' +
    '.fb-pl b{display:inline-block;background:#FFD400;color:#0A1A3F;padding:.3vh 1vw;margin-right:1vw;letter-spacing:.2em}' +
    '@keyframes fb-in{to{opacity:1}}@keyframes fb-out{from{opacity:1}to{opacity:0}}' +
    '@keyframes fb-pop{0%{opacity:0;transform:scale(2.6)}60%{opacity:1;transform:scale(.94)}100%{opacity:1;transform:scale(1)}}' +
    '@keyframes fb-shine{from{background-position:130% 0,0 0}to{background-position:-30% 0,0 0}}' +
    '@keyframes fb-lt{to{opacity:1;transform:translateY(0)}}';

  // ---------- Maç skoru rozeti (yalnız ekran koruyucuda; maç canlıyken) ----------
  var ROZET_CSS = '.fb-skor{position:fixed;top:1.4vh;left:50%;transform:translateX(-50%);z-index:2147483000;display:flex;flex-direction:row;align-items:center;gap:.8em;white-space:nowrap;background:rgba(8,22,52,.92);border:2px solid #FFD400;border-radius:1.6vh;padding:.8vh 1.2vw;box-sizing:border-box;font-family:"Arial Black",Impact,"Segoe UI",system-ui,sans-serif;font-weight:900;font-size:2.2vw;font-size:min(2.2vw,3.2vh);color:#fff;box-shadow:0 .6vh 2vh rgba(0,0,0,.5);pointer-events:none}.fb-skor .t{flex:1 1 0;min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:.9em;letter-spacing:.02em}.fb-skor .e{text-align:right}.fb-skor .m{display:flex;flex-direction:column;align-items:center;flex:0 0 auto}.fb-skor .m i{font-style:normal;color:#FFD400;font-size:.8em;letter-spacing:.06em;line-height:1.1}.fb-skor .m b{color:#FFD400;font-size:1.9em;line-height:1.05;letter-spacing:.05em}';
  var rozet = null, rozetMetin = null;
  function rozetKonumla() {
    // hava kutusunun hemen üstüne, aynı genişlikte (kutu yoksa üst ortada kalır)
    try {
      if (!rozet || typeof document.getElementById !== 'function' || !rozet.style) return;
      var h = document.getElementById('hava');
      if (!h || !h.getBoundingClientRect) return;
      var r = h.getBoundingClientRect(), vh = window.innerHeight || 0;
      if (!r.width || !vh) return;
      rozet.style.left = r.left + 'px'; rozet.style.width = r.width + 'px'; rozet.style.transform = 'none';
      rozet.style.top = 'auto'; rozet.style.bottom = Math.round(vh - r.top + 8) + 'px';
    } catch (e) { /* konumlama yedeği: üst orta */ }
  }
  function rozetGuncelle(mac) {
    if (!mac || (mac.durum !== 'CANLI' && mac.durum !== 'DEVRE')) {
      if (rozet && rozet.parentNode) rozet.parentNode.removeChild(rozet);
      rozet = null; rozetMetin = null; return;
    }
    var yazi = buyuk(mac.ev) + '|' + (Number(mac.skorEv) || 0) + '-' + (Number(mac.skorDep) || 0) + '|' + buyuk(mac.dep) + '|' + (mac.durum === 'DEVRE' ? 'DEVRE' : String(mac.dakika || ''));
    if (rozet && rozetMetin === yazi) { rozetKonumla(); return; }
    if (rozet && rozet.parentNode) rozet.parentNode.removeChild(rozet);
    rozet = el('div', 'fb-skor', document.body);
    el('style', null, rozet, ROZET_CSS);
    var dk = mac.durum === 'DEVRE' ? 'DEVRE' : (mac.dakika ? String(mac.dakika).replace(/'?$/, "'") : '');
    el('span', 't e', rozet, buyuk(mac.ev));
    var orta = el('div', 'm', rozet);
    if (dk) el('i', null, orta, dk);
    el('b', null, orta, (Number(mac.skorEv) || 0) + ' - ' + (Number(mac.skorDep) || 0));
    el('span', 't', rozet, buyuk(mac.dep));
    rozetMetin = yazi;
    rozetKonumla();
  }
  var KENDI_SAYFA = !!(window.location && /^\/fb(\/|$)/.test(window.location.pathname || ''));

  // ---------- Canvas sahnesi ----------
  function sahne(canvas, ctx, W, H, dpr) {
    var gw = Math.min(W * 0.8, H * 1.1), gh = gw * 0.42, cx = W / 2, top = H * 0.34;
    var bw = gw * 0.78, bh = gh * 0.7, bx = cx - bw / 2, by = top + gh * 0.12;
    var COLS = 26, ROWS = 11, N = (COLS + 1) * (ROWS + 1);
    var rx = new Array(N), ry = new Array(N), dx = new Array(N), dy = new Array(N), vx = new Array(N), vy = new Array(N);
    var i, j, k;
    for (j = 0; j <= ROWS; j++) for (i = 0; i <= COLS; i++) {
      k = j * (COLS + 1) + i; rx[k] = bx + bw * i / COLS; ry[k] = by + bh * j / ROWS; dx[k] = dy[k] = vx[k] = vy[k] = 0;
    }
    var hx = cx + gw * 0.05, hy = by + bh * 0.45;
    var hi = Math.round((hx - bx) / bw * COLS), hj = Math.round((hy - by) / bh * ROWS), hk = hj * (COLS + 1) + hi;
    var T0 = 0.15, FLIGHT = 0.95, TI = T0 + FLIGHT;
    var r0 = gw * 0.11, r1 = gw * 0.05;
    var P0 = { x: W * 0.06, y: H * 0.98 }, PC = { x: W * 0.22, y: H * 0.52 };
    var impact = false, trail = [], conf = [], lastSpawn = 0;
    var KS = 30, CS = 1400, DAMP = 1.6;

    function fizik(dt) {
      var x, y, a, b, c, d, kk;
      for (y = 1; y < ROWS; y++) for (x = 1; x < COLS; x++) {
        kk = y * (COLS + 1) + x; a = kk - 1; b = kk + 1; c = kk - (COLS + 1); d = kk + (COLS + 1);
        vx[kk] += (-KS * dx[kk] + CS * (dx[a] + dx[b] + dx[c] + dx[d] - 4 * dx[kk])) * dt;
        vy[kk] += (-KS * dy[kk] + CS * (dy[a] + dy[b] + dy[c] + dy[d] - 4 * dy[kk])) * dt;
      }
      var sonum = 1 - DAMP * dt;
      for (y = 1; y < ROWS; y++) for (x = 1; x < COLS; x++) {
        kk = y * (COLS + 1) + x; vx[kk] *= sonum; vy[kk] *= sonum; dx[kk] += vx[kk] * dt; dy[kk] += vy[kk] * dt;
      }
    }
    function darbe() {
      var R = gw * 0.16, mag = gw * 0.5, q, f, rr, ddx, ddy;
      for (q = 0; q < N; q++) {
        ddx = rx[q] - hx; ddy = ry[q] - hy; rr = Math.sqrt(ddx * ddx + ddy * ddy); f = Math.exp(-(rr / R) * (rr / R));
        vx[q] += 0.7 * mag * f; vy[q] += -0.3 * mag * f;
      }
    }
    function px(q) { return rx[q] + dx[q]; }
    function py(q) { return ry[q] + dy[q]; }

    function top_(t) {
      // yayın ışıkları
      var g, a, s;
      for (s = -1; s <= 1; s += 2) {
        ctx.save(); ctx.translate(cx + s * W * 0.08, -H * 0.02); ctx.rotate(s * (0.38 + 0.07 * Math.sin(t * 0.7 + s)));
        g = ctx.createLinearGradient(0, 0, 0, H * 1.15); g.addColorStop(0, 'rgba(255,212,0,.17)'); g.addColorStop(1, 'rgba(255,212,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-W * 0.02, 0); ctx.lineTo(W * 0.02, 0); ctx.lineTo(W * 0.2, H * 1.15); ctx.lineTo(-W * 0.2, H * 1.15); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      // zemin parıltısı
      g = ctx.createRadialGradient(cx, top + gh * 1.02, 0, cx, top + gh * 1.02, gw * 0.62);
      g.addColorStop(0, 'rgba(255,212,0,.20)'); g.addColorStop(1, 'rgba(255,212,0,0)');
      ctx.save(); ctx.translate(0, top + gh * 1.02); ctx.scale(1, 0.18); ctx.translate(0, -(top + gh * 1.02)); ctx.fillStyle = g; ctx.fillRect(cx - gw * 0.7, top + gh * 1.02 - gw * 0.7, gw * 1.4, gw * 1.4); ctx.restore();
    }
    function ag() {
      var x, y, kk, t3, lw = Math.max(1, gw * 0.0022);
      // arka düzlem dolgusu
      ctx.fillStyle = 'rgba(3,8,26,.55)'; ctx.fillRect(bx, by, bw, bh);
      ctx.lineWidth = lw; ctx.strokeStyle = 'rgba(214,226,250,.34)';
      // yan ve üst ağlar (ön çerçeveden arka düzleme)
      var fl = cx - gw / 2, fr = cx + gw / 2;
      ctx.beginPath();
      for (j = 0; j <= ROWS; j++) {
        var fy = top + gh * j / ROWS;
        kk = j * (COLS + 1); ctx.moveTo(fl, fy); ctx.lineTo(px(kk), py(kk));
        kk = j * (COLS + 1) + COLS; ctx.moveTo(fr, fy); ctx.lineTo(px(kk), py(kk));
      }
      for (i = 0; i <= COLS; i++) { ctx.moveTo(fl + gw * i / COLS, top); ctx.lineTo(px(i), py(i)); }
      for (t3 = 1; t3 <= 2; t3++) {
        var tt = t3 / 3;
        for (i = 0; i <= COLS; i++) { var fx = fl + gw * i / COLS, qx = fx + (px(i) - fx) * tt, qy = top + (py(i) - top) * tt; if (i === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy); }
        for (j = 0; j <= ROWS; j++) {
          var fy2 = top + gh * j / ROWS, k0 = j * (COLS + 1), k1 = k0 + COLS;
          var ax = fl + (px(k0) - fl) * tt, ay = fy2 + (py(k0) - fy2) * tt;
          if (j === 0) ctx.moveTo(ax, ay); else ctx.lineTo(ax, ay);
        }
        for (j = 0; j <= ROWS; j++) {
          var fy3 = top + gh * j / ROWS, k2 = j * (COLS + 1) + COLS;
          var cx2 = fr + (px(k2) - fr) * tt, cy2 = fy3 + (py(k2) - fy3) * tt;
          if (j === 0) ctx.moveTo(cx2, cy2); else ctx.lineTo(cx2, cy2);
        }
      }
      ctx.stroke();
      // arka ağ ızgarası
      ctx.strokeStyle = 'rgba(226,234,255,.55)'; ctx.beginPath();
      for (y = 0; y <= ROWS; y++) for (x = 0; x <= COLS; x++) { kk = y * (COLS + 1) + x; if (x === 0) ctx.moveTo(px(kk), py(kk)); else ctx.lineTo(px(kk), py(kk)); }
      for (x = 0; x <= COLS; x++) for (y = 0; y <= ROWS; y++) { kk = y * (COLS + 1) + x; if (y === 0) ctx.moveTo(px(kk), py(kk)); else ctx.lineTo(px(kk), py(kk)); }
      ctx.stroke();
    }
    function direkler() {
      var fl = cx - gw / 2, fr = cx + gw / 2, w = Math.max(5, gw * 0.016), g = ctx.createLinearGradient(0, top, 0, top + gh);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c9d3e6');
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = w * 1.25;
      ctx.beginPath(); ctx.moveTo(fl + w * 0.4, top + gh + w * 0.3); ctx.lineTo(fl + w * 0.4, top + w * 0.3); ctx.lineTo(fr + w * 0.4, top + w * 0.3); ctx.lineTo(fr + w * 0.4, top + gh + w * 0.3); ctx.stroke();
      ctx.strokeStyle = g; ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(fl, top + gh); ctx.lineTo(fl, top); ctx.lineTo(fr, top); ctx.lineTo(fr, top + gh); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = Math.max(1, w * 0.18);
      ctx.beginPath(); ctx.moveTo(fl - w * 0.2, top + gh); ctx.lineTo(fl - w * 0.2, top - w * 0.2); ctx.lineTo(fr + w * 0.2, top - w * 0.2); ctx.lineTo(fr + w * 0.2, top + gh); ctx.stroke();
    }
    function bes(c, x, y, rad, rot, dolgu) {
      var a;
      c.beginPath();
      for (a = 0; a < 5; a++) { var an = rot + a * Math.PI * 2 / 5 - Math.PI / 2; if (a === 0) c.moveTo(x + Math.cos(an) * rad, y + Math.sin(an) * rad); else c.lineTo(x + Math.cos(an) * rad, y + Math.sin(an) * rad); }
      c.closePath(); if (dolgu) c.fill();
    }
    function top_ciz(x, y, r, rot) {
      var g, a;
      ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
      g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#e8ecf4'); g.addColorStop(1, '#a9b3c6');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
      ctx.fillStyle = '#131927'; bes(ctx, 0, 0, r * 0.36, 0, true);
      ctx.strokeStyle = '#c3cad8'; ctx.lineWidth = Math.max(1, r * 0.05);
      for (a = 0; a < 5; a++) {
        var an = a * Math.PI * 2 / 5 - Math.PI / 2;
        ctx.beginPath(); ctx.moveTo(Math.cos(an) * r * 0.36, Math.sin(an) * r * 0.36); ctx.lineTo(Math.cos(an) * r * 0.66, Math.sin(an) * r * 0.66); ctx.stroke();
        ctx.fillStyle = '#131927'; bes(ctx, Math.cos(an) * r * 1.0, Math.sin(an) * r * 1.0, r * 0.38, an + Math.PI / 2, true);
      }
      ctx.restore();
      g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.2, x, y, r * 1.05); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.7, 'rgba(10,20,60,0)'); g.addColorStop(1, 'rgba(10,20,60,.5)');
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.ellipse(x - r * 0.36, y - r * 0.42, r * 0.2, r * 0.12, -0.7, 0, Math.PI * 2); ctx.fill();
    }
    function konfeti(t, dt) {
      var n, c, renk = ['#FFD400', '#FFE680', '#ffffff', '#2f58c4'];
      if (t > 1.1 && t < 3.8 && conf.length < 100) {
        while (lastSpawn < (t - 1.1) * 30 && conf.length < 100) {
          lastSpawn++; conf.push({ x: Math.random() * W, y: -20, vx: (Math.random() - 0.5) * W * 0.08, vy: H * (0.12 + Math.random() * 0.2), w: 6 + Math.random() * 8, h: 10 + Math.random() * 10, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8, c: renk[(Math.random() * renk.length) | 0], ph: Math.random() * 6 });
        }
      }
      for (n = conf.length - 1; n >= 0; n--) {
        c = conf[n]; c.y += c.vy * dt; c.x += (c.vx + Math.sin(t * 3 + c.ph) * W * 0.03) * dt; c.rot += c.vr * dt;
        if (c.y > H + 30) { conf.splice(n, 1); continue; }
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot); ctx.fillStyle = c.c; ctx.globalAlpha = 0.9; ctx.fillRect(-c.w / 2, -c.h * Math.abs(Math.cos(c.rot * 1.7)) / 2, c.w, c.h * Math.abs(Math.cos(c.rot * 1.7)) + 1); ctx.restore();
      }
    }

    var lastT = 0;
    return function (t) {
      var dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      var adim = Math.ceil(dt / (1 / 120)), s, u, e, bxp, byp, rr, rot;
      if (!impact && t >= TI) { impact = true; darbe(); }
      if (impact) for (s = 0; s < adim; s++) fizik(dt / adim);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
      var zoom = 1 + 0.035 * Math.min(1, t / 9);
      ctx.save(); ctx.translate(cx, H * 0.5); ctx.scale(zoom, zoom); ctx.translate(-cx, -H * 0.5);
      top_(t); ag(); direkler();

      // top
      if (t >= T0) {
        u = Math.max(0, Math.min(1, (t - T0) / FLIGHT)); e = u * u;
        if (u < 1) {
          bxp = (1 - e) * (1 - e) * P0.x + 2 * (1 - e) * e * PC.x + e * e * hx; byp = (1 - e) * (1 - e) * P0.y + 2 * (1 - e) * e * PC.y + e * e * hy;
          rr = r0 + (r1 - r0) * e; rot = u * 9;
          trail.push({ x: bxp, y: byp, r: rr }); if (trail.length > 7) trail.shift();
          for (s = 0; s < trail.length - 1; s++) { ctx.fillStyle = 'rgba(255,255,255,' + (0.05 + 0.03 * s) + ')'; ctx.beginPath(); ctx.arc(trail[s].x, trail[s].y, trail[s].r * (0.6 + 0.05 * s), 0, Math.PI * 2); ctx.fill(); }
        } else {
          var sink = 10 * (1 - Math.exp(-(t - TI) * 1.5));
          bxp = hx + dx[hk]; byp = hy + dy[hk] + sink; rr = r1; rot = 9 + (t - TI) * 0.6 * Math.exp(-(t - TI));
        }
        top_ciz(bxp, byp, rr, rot);
      }
      // şok halkaları
      if (t >= TI) {
        var q, ph;
        for (q = 0; q < 2; q++) {
          ph = (t - TI - q * 0.14) / 0.9;
          if (ph > 0 && ph < 1) { ctx.strokeStyle = 'rgba(255,212,0,' + (0.7 * (1 - ph)) + ')'; ctx.lineWidth = Math.max(2, gw * 0.01 * (1 - ph) + 1); ctx.beginPath(); ctx.arc(hx, hy, gw * 0.06 + ph * gw * 0.4, 0, Math.PI * 2); ctx.stroke(); }
        }
      }
      konfeti(t, dt);
      ctx.restore();
      // tek beyaz parlama (saniyede 3'ten az)
      if (t >= TI && t < TI + 0.28) { ctx.fillStyle = 'rgba(255,255,255,' + (0.32 * (1 - (t - TI) / 0.28)) + ')'; ctx.fillRect(0, 0, W, H); }
    };
  }

  function fbGolOynat(data) {
    if (playing) return;
    data = data || {};
    playing = true;

    var overlay = el('div', 'fb-gol-overlay', document.body);
    overlay.setAttribute('aria-hidden', 'true');
    el('style', null, overlay, CSS);
    var canvas = el('canvas', 'fb-cv', overlay);

    var title = el('div', 'fb-ttl', overlay);
    el('span', null, title, 'GOOOL!');

    var lt = el('div', 'fb-lt', overlay);
    var bar = el('div', 'fb-bar', lt);
    var ev = buyuk(data.ev), dep = buyuk(data.dep);
    var parts = String(data.skor || '').split('-');
    el('div', 'fb-tm ev' + (/FENERBAH/.test(ev) ? ' fb' : ''), bar, ev);
    var sc = el('div', 'fb-sc', bar);
    el('span', null, sc, parts[0] || '');
    el('i', null, sc, '-');
    el('span', null, sc, parts[1] || '');
    el('div', 'fb-tm dep' + (/FENERBAH/.test(dep) ? ' fb' : ''), bar, dep);
    if (data.oyuncu) {
      var pl = el('div', 'fb-pl', lt);
      el('b', null, pl, 'GOL');
      el('span', null, pl, buyuk(data.oyuncu));
    }

    var alive = true;
    var ctx = null;
    try { ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null; } catch (e) { ctx = null; }
    if (ctx && window.innerWidth) {
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5), W = window.innerWidth, H = window.innerHeight;
      canvas.setAttribute('width', String(Math.round(W * dpr)));
      canvas.setAttribute('height', String(Math.round(H * dpr)));
      var ciz = sahne(canvas, ctx, W, H, dpr), t0 = null;
      var raf = window.requestAnimationFrame ? function (f) { window.requestAnimationFrame(f); } : function (f) { setTimeout(function () { f(Date.now()); }, 33); };
      var kare = function (ts) {
        if (!alive) return;
        if (t0 === null) t0 = ts;
        try { ciz((ts - t0) / 1000); } catch (e) { alive = false; return; }
        raf(kare);
      };
      raf(kare);
    }

    setTimeout(function () { overlay.setAttribute('class', 'fb-gol-overlay fb-gol-out'); }, SURE - 600);
    setTimeout(function () {
      alive = false;
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      playing = false;
    }, SURE);
  }

  window.fbGolOynat = fbGolOynat;

  function poll() {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timeout = setTimeout(function () { if (controller) controller.abort(); }, 5000);
    fetch('/fb/api/gol', { method: 'GET', signal: controller ? controller.signal : undefined })
      .then(function (response) { if (!response.ok) throw new Error('HTTP'); return response.json(); })
      .then(function (data) {
        if (!KENDI_SAYFA && data) rozetGuncelle(data.mac);
        if (playing || !data || data.id === null || data.id === undefined) return;
        var id = String(data.id);
        if (!initialized) { initialized = true; previousId = id; return; }
        if (id === previousId) return;
        previousId = id;
        if (Number(data.yas) < 25000 && !played[id]) { played[id] = true; fbGolOynat(data); }
      })
      .catch(function () {})
      .then(function () { clearTimeout(timeout); setTimeout(poll, 2000); });
  }

  if (window.location && /(?:\?|&)golTest=1(?:&|$)/.test(window.location.search || '')) {
    setTimeout(function () { fbGolOynat({ skor: '1-0', ev: 'Fenerbahçe', dep: 'Trabzonspor', oyuncu: 'Tadic' }); }, 1000);
  }
  setTimeout(poll, 2000);
}());
