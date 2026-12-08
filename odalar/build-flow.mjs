// "Odalar" sekmesi: yalnız GET /odalar sayfası + 2 iHost UI kartı (SONER SMART HOME – ODALAR panosu).
// Veri/komut mevcut /panel/api, /tvac/api, /kapi adreslerinden; hiçbir mevcut akışa dokunmaz.
// Kullanım: node build-flow.mjs        → flow.json
//           node build-flow.mjs yukle  → yoksa yeni sekme (POST /flow), varsa güncelle (PUT /flow/<id>)
// Geri alma: DELETE /flow/<id> + panoyu ve 2 UI kartını sil.
import fs from 'node:fs';
const yol = (f) => new URL(f, import.meta.url);
const html = fs.readFileSync(yol('./odalar.html'), 'utf8').replace('<script src="ornek-veri.js"></script>\n', '').replace('<script src="ornek-veri.js"></script>\r\n', '');
// Kamera kartlarının oynatıcısı: kapı sayfasının kopyası, yazısız. ?tani=1 → hangi yolla kaç saniyede açıldığını gösterir.
const tani = `<script>if(/tani=1/.test(location.search)){var T=Date.now(),g=null,e=document.createElement('div');e.style.cssText='position:absolute;right:6px;bottom:4px;font:600 20px sans-serif;color:#ff0;background:#000b;padding:2px 8px;z-index:3';document.body.appendChild(e);setInterval(function(){if(!g&&v.videoWidth&&v.currentTime>0)g=((Date.now()-T)/1000).toFixed(1);e.textContent=mod+' hata:'+webrtcHata+' '+(g?'açıldı '+g+' sn':Math.round((Date.now()-T)/1000)+' sn')},500)}</script>`;
const kamera = fs.readFileSync(yol('../kapi-kamera/kapi.html'), 'utf8')
  .replace('<div id="d">Kapı</div>', '<div id="d" hidden></div>')
  .replace('</body>', () => tani + '</body>')
  // Tablet H.265'i WebRTC ile açamıyor (3 boş deneme): bu iki kamerada doğrudan HLS
  .replace('if (window.RTCPeerConnection) webrtcBaglan(); else hlsBasla();', () => `var h265Yok = /^(ust_kat|yatak_odasi)$/.test(SRC) && !(window.RTCRtpReceiver && RTCRtpReceiver.getCapabilities && RTCRtpReceiver.getCapabilities('video').codecs.some(function (c) { return /H265/i.test(c.mimeType); }));
if (window.RTCPeerConnection && !h265Yok) webrtcBaglan(); else hlsBasla();`)
  // go2rtc H.265'te ilk parçayı ~3 sn hazırlayamayıp 404 veriyor: oturumu baştan açmak yerine aynı parçayı yeniden iste (TV uygulamasındaki ayar)
  .replace('new Hls({ liveSyncDurationCount: 2, maxBufferLength: 10 })', () => `new Hls({ liveSyncDurationCount: 2, maxBufferLength: 10,
      fragLoadPolicy: { default: { maxTimeToFirstByteMs: 15000, maxLoadTimeMs: 30000, timeoutRetry: { maxNumRetry: 6, retryDelayMs: 500, maxRetryDelayMs: 1000 }, errorRetry: { maxNumRetry: 20, retryDelayMs: 500, maxRetryDelayMs: 1000, shouldRetry: function (c, n) { return n < 20; } } } },
      playlistLoadPolicy: { default: { maxTimeToFirstByteMs: 10000, maxLoadTimeMs: 20000, timeoutRetry: { maxNumRetry: 4, retryDelayMs: 500, maxRetryDelayMs: 1000 }, errorRetry: { maxNumRetry: 8, retryDelayMs: 500, maxRetryDelayMs: 1000, shouldRetry: function (c, n) { return n < 8; } } } } })`)
  // Yedek yayın: oturum hazır olana kadar canlı tutulur (kamera-hls.js); bekçi hazırlık sırasında karışmaz
  .replace('function hlsYeniden() {', () => fs.readFileSync(yol('./kamera-hls.js'), 'utf8') + 'function hlsAc(u) {')
  .replace("var u = '/kapi/api/stream.m3u8?src=' + SRC + '&mp4&_=' + Date.now();", '')
  .replace('if (v.paused) oynat(v);', () => "if (mod === 'hls' && (hazirlik || (v.currentTime === 0 && Date.now() - hlsT < 15000))) return;  // hazırlanırken karışma\n  if (v.paused) oynat(v);");
const Z = 'od0a1a7000000001';
const n = (id, o) => ({ id: 'od' + id, z: Z, ...o });
const kartFn = String.raw`
const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
const cagir = (method, govde) => new Promise((ok, red) => {
  const s = govde ? JSON.stringify(govde) : null;
  const r = http.request({ hostname: '192.168.1.112', port: 80, path: '/open-api/v1/rest/ui/cards', method, timeout: 15000,
    headers: Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, s ? { 'Content-Length': Buffer.byteLength(s) } : {}) }, res => {
    let b = ''; res.on('data', d => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ ham: b.slice(0, 200) }); } });
  });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı')));
  if (s) r.write(s); r.end();
});
const liste = await cagir('GET');
if (!liste || liste.error !== 0) { flow.set('kartlar', { durum: 'liste alınamadı' }); return null; }
const kartlar = (liste.data && (liste.data.card_list || liste.data.cards || liste.data)) || [];
const sonuc = {};
for (const [g, ad] of [['sol', 'ODALAR'], ['sag', 'ODA CİHAZLARI'], ['kam&c=kapi', 'ODALAR KAPI KAMERASI'], ['kam&c=ust_kat', 'ODALAR ÜST KAT KAMERASI'], ['kam&c=yatak_odasi', 'ODALAR YATAK KAMERASI'], ['kam&c=cocuk_odasi', 'ODALAR ÇOCUK KAMERASI']]) {
  const SRC = 'http://192.168.1.112:1880/odalar?kart=' + g;
  const k = kartlar.find(x => JSON.stringify(x).includes('/odalar?kart=' + g));
  if (k) { sonuc[g] = { durum: 'zaten var', id: k.id || k.card_id }; continue; }
  const r = await cagir('POST', { label: ad,
    web_settings: { default: '2×1', dimensions: [{ size: '2×1', src: SRC }, { size: '1×1', src: SRC }], drawer_component: { src: SRC } },
    cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src: SRC }] } });
  sonuc[g] = { durum: r && r.error === 0 ? 'oluşturuldu' : 'hata', id: r && r.data && (r.data.id || r.data.card_id), yanit: JSON.stringify(r).slice(0, 200) };
}
flow.set('kartlar', sonuc);
return null;`;
const flow = {
  id: Z, label: 'Odalar', info: 'SONER SMART HOME – ODALAR. Kaynak: odalar\\',
  nodes: [
    n('in', { type: 'http in', name: 'GET /odalar', url: '/odalar', method: 'get', x: 150, y: 60, wires: [['odtp']] }),
    n('tp', { type: 'template', name: 'odalar.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: html, output: 'str', x: 330, y: 60, wires: [['odhd']] }),
    n('hd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 500, y: 60, wires: [['odout']] }),
    n('kin', { type: 'inject', name: 'bir kez (kamera kartları)', props: [], repeat: '', crontab: '', once: true, onceDelay: '5', topic: '', x: 150, y: 140, wires: [['odkfn']] }),
    n('kfn', { type: 'function', name: 'Cast kartlarını oluştur', func: kartFn, outputs: 0, libs: [{ var: 'fs', module: 'fs' }, { var: 'http', module: 'http' }], x: 380, y: 140, wires: [] }),
    n('kgi', { type: 'http in', name: 'GET /odalar/api/kartlar', url: '/odalar/api/kartlar', method: 'get', x: 170, y: 200, wires: [['odkgf']] }),
    n('kgf', { type: 'function', name: 'kart durumu', outputs: 1, x: 380, y: 200, func: "msg.headers = {'content-type':'application/json','cache-control':'no-store'};\nmsg.payload = flow.get('kartlar') || { durum: 'bekliyor' };\nreturn msg;", wires: [['odout']] }),
    n('ain', { type: 'http in', name: 'GET /odalar/arkaplan.svg', url: '/odalar/arkaplan.svg', method: 'get', x: 180, y: 260, wires: [['odatp']] }),
    n('atp', { type: 'template', name: 'arkaplan.svg', field: 'payload', fieldType: 'msg', format: 'text', syntax: 'plain', template: fs.readFileSync(yol('./arkaplan.svg'), 'utf8'), output: 'str', x: 400, y: 260, wires: [['odahd']] }),
    n('ahd', { type: 'change', name: 'başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"image/svg+xml","cache-control":"no-cache"}', tot: 'json' }], x: 570, y: 260, wires: [['odout']] }),
    n('cin', { type: 'http in', name: 'GET /odalar/kamera', url: '/odalar/kamera', method: 'get', x: 170, y: 320, wires: [['odctp']] }),
    n('ctp', { type: 'template', name: 'kamera.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: kamera, output: 'str', x: 400, y: 320, wires: [['odhd']] }),
    n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 700, y: 60, wires: [] }),
  ],
};
fs.writeFileSync(yol('./flow.json'), JSON.stringify(flow, null, 1));
console.log('flow.json yazıldı, düğüm:', flow.nodes.length);

if (process.argv[2] === 'yukle') {
  const R = 'http://192.168.1.112:1880';
  const H = { 'x-otomasyon-token': fs.readFileSync(yol('../xiaomi-kopru/gizli/nodered-otomasyon-token.txt'), 'utf8').trim(), 'content-type': 'application/json', 'Node-RED-API-Version': 'v2' };
  const once = await (await fetch(R + '/flows', { headers: H })).json();
  const damga = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
  fs.writeFileSync(yol(`../ev-paneli/yedek/flows-odalar-oncesi-${damga}.json`), JSON.stringify(once));
  const var_ = once.flows.find((x) => x.type === 'tab' && x.label === 'Odalar');
  const r = await fetch(R + '/flow' + (var_ ? '/' + var_.id : ''), { method: var_ ? 'PUT' : 'POST', headers: H, body: JSON.stringify(var_ ? { ...flow, id: var_.id, nodes: flow.nodes.map((x) => ({ ...x, z: var_.id })) } : flow) });
  console.log(var_ ? 'güncellendi' : 'yeni sekme', r.status, await r.text());
}
