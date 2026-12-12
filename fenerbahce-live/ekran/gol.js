(function () {
  'use strict';

  var SVG = 'http://www.w3.org/2000/svg';
  var previousId = null;
  var initialized = false;
  var playing = false;
  var played = Object.create(null);

  function node(tag, attrs, parent, svg) {
    var item = svg ? document.createElementNS(SVG, tag) : document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (key) { item.setAttribute(key, attrs[key]); });
    if (parent) parent.appendChild(item);
    return item;
  }

  function fbGolOynat(data) {
    if (playing) return;
    data = data || {};
    playing = true;
    var overlay = node('div', { class: 'fb-gol-overlay', 'aria-hidden': 'true' }, document.body);
    var style = node('style', null, overlay);
    style.textContent = '.fb-gol-overlay{position:fixed;inset:0;z-index:2147483647;pointer-events:none;background:rgba(6,14,36,.88);opacity:0;animation:fb-in .3s ease-out forwards;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#fff;overflow:hidden}.fb-gol-stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}.fb-gol-svg{width:78vw;height:62vh;margin-top:16vh;max-width:100vw;overflow:visible}.fb-net{transform-box:fill-box;transform-origin:50% 0;animation:fb-net 1.8s 1.35s ease-out both}.fb-ball{transform-box:fill-box;transform-origin:center;animation:fb-shot 1.25s ease-in forwards,fb-settle 1s 1.25s ease-out forwards}.fb-copy{position:absolute;top:3%;left:0;right:0;text-align:center;opacity:0;animation:fb-copy .55s 1.22s cubic-bezier(.2,1.4,.5,1) forwards}.fb-title{font-size:clamp(42px,9vw,100px);line-height:1;font-weight:1000;letter-spacing:.04em;color:#FFD400;text-shadow:0 0 18px rgba(255,212,0,.48)}.fb-score{margin-top:14px;font-size:clamp(17px,3vw,32px);font-weight:750}.fb-player{margin-top:7px;color:#FFD400;font-size:clamp(15px,2.4vw,25px);font-weight:700}.fb-gol-out{animation:fb-out .6s ease-in forwards}@keyframes fb-in{to{opacity:1}}@keyframes fb-out{to{opacity:0}}@keyframes fb-copy{0%{opacity:0;transform:scale(.55)}75%{opacity:1;transform:scale(1.08)}100%{opacity:1;transform:scale(1)}}@keyframes fb-shot{0%{transform:translate(-520px,300px) scale(1.5) rotate(0)}70%{transform:translate(10px,-20px) scale(.62) rotate(520deg)}100%{transform:translate(18px,-8px) scale(.55) rotate(680deg)}}@keyframes fb-settle{0%{translate:0 0}40%{translate:-14px 10px}100%{translate:0 0}}@keyframes fb-net{0%{transform:skewX(0) scale(1)}20%{transform:skewX(5deg) scale(1.06,.96)}40%{transform:skewX(-4deg) scale(.97,1.05)}60%{transform:skewX(2.6deg) scale(1.03,.99)}80%{transform:skewX(-1.2deg) scale(.99,1.01)}100%{transform:skewX(0) scale(1)}}';

    var stage = node('div', { class: 'fb-gol-stage' }, overlay);
    var svg = node('svg', { class: 'fb-gol-svg', viewBox: '0 0 900 560', preserveAspectRatio: 'xMidYMid meet' }, stage, true);
    var net = node('g', { class: 'fb-net' }, svg, true);
    node('path', { d: 'M170 125 L730 125 L790 425 L110 425 Z', fill: 'rgba(210,225,245,.035)', stroke: '#fff', 'stroke-width': '13', 'stroke-linejoin': 'round' }, net, true);
    for (var x = 190; x <= 710; x += 40) node('line', { x1: x, y1: 132, x2: 450 + (x - 450) * .84, y2: 418, stroke: '#dce5f2', 'stroke-width': '1.3', opacity: '.42' }, net, true);
    for (var y = 165; y <= 405; y += 32) node('line', { x1: 170 + (y - 125) * .20, y1: y, x2: 730 - (y - 125) * .20, y2: y, stroke: '#dce5f2', 'stroke-width': '1.3', opacity: '.42' }, net, true);

    var ballPos = node('g', { transform: 'translate(450 280)' }, svg, true);
    var ball = node('g', { class: 'fb-ball' }, ballPos, true);
    node('circle', { cx: 0, cy: 0, r: 28, fill: '#fff' }, ball, true);
    node('polygon', { points: '0,-12 11,-4 7,9 -7,9 -11,-4', fill: '#11141a' }, ball, true);
    [[0,-23],[22,-7],[14,20],[-14,20],[-22,-7]].forEach(function (p) {
      node('polygon', { points: p[0]+','+(p[1]-5)+' '+(p[0]+5)+','+(p[1]-2)+' '+(p[0]+4)+','+(p[1]+4)+' '+(p[0]-4)+','+(p[1]+4)+' '+(p[0]-5)+','+(p[1]-2), fill: '#11141a' }, ball, true);
    });

    var copy = node('div', { class: 'fb-copy' }, stage);
    node('div', { class: 'fb-title' }, copy).textContent = 'GOOOL!';
    node('div', { class: 'fb-score' }, copy).textContent = String(data.ev || '') + ' ' + String(data.skor || '') + ' ' + String(data.dep || '');
    if (data.oyuncu) node('div', { class: 'fb-player' }, copy).textContent = String(data.oyuncu);
    setTimeout(function () { overlay.className += ' fb-gol-out'; }, 8400);
    setTimeout(function () {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      playing = false;
    }, 9000);
  }

  window.fbGolOynat = fbGolOynat;

  function poll() {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timeout = setTimeout(function () { if (controller) controller.abort(); }, 5000);
    fetch('/fb/api/gol', { method: 'GET', signal: controller ? controller.signal : undefined })
      .then(function (response) { if (!response.ok) throw new Error('HTTP'); return response.json(); })
      .then(function (data) {
        if (playing || !data || data.id == null) return;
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
