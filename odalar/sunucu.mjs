// Yalnız yerel önizleme: node odalar/sunucu.mjs  →  http://localhost:8765
// /cast-ornek = CAST'te iki 6×6 kartın yan yana görünümünün taklidi
import http from 'node:http';
import fs from 'node:fs';

const oku = (ad) => fs.readFileSync(new URL(ad, import.meta.url));
const castOrnek = `<!DOCTYPE html><meta charset="utf-8"><body style="margin:0;height:100vh;background:linear-gradient(60deg,#6b4a24,#6d2f52,#332a63,#16294a);display:flex;flex-wrap:wrap;align-content:flex-start;overflow:auto;gap:1vw;align-items:center;justify-content:center">
<style>iframe{width:48.5vw;height:48.5vw;border:1px solid #ffffff33;border-radius:14px;background:#ffffff1f}iframe.k{height:24vw}</style>
<iframe src="/odalar.html?kart=sol"></iframe><iframe src="/odalar.html?kart=sag"></iframe><iframe class="k" src="/odalar.html?kart=kam&c=kapi"></iframe><iframe class="k" src="/odalar.html?kart=kam&c=ust_kat"></iframe>`;

http.createServer((q, s) => {
  const yol = q.url.split('?')[0];
  const tur = (t) => s.writeHead(200, { 'content-type': t + '; charset=utf-8', 'cache-control': 'no-store' });
  if (yol === '/' || yol === '/odalar.html') { tur('text/html'); s.end(oku('odalar.html')); }
  else if (yol === '/ornek-veri.js') { tur('text/javascript'); s.end(oku('ornek-veri.js')); }
  else if (yol === '/cast-ornek') { tur('text/html'); s.end(castOrnek); }
  else { s.writeHead(404); s.end(); }
}).listen(8765, '127.0.0.1', () => console.log('http://localhost:8765'));
