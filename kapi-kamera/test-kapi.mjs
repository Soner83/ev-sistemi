// kapi.html WebRTC bağlantı mantığı testi: sahte saat + sahte RTCPeerConnection (kameraya/ağa dokunmaz).
// Çalıştır:  node test-kapi.mjs
import { readFileSync } from 'fs';
import vm from 'vm';

const html = readFileSync(new URL('./kapi.html', import.meta.url), 'utf8');
const kod = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((x) => x[1]).join('\n');
const tick = () => new Promise((r) => setImmediate(r));

async function kur({ ilkKareMs }) {
  let now = 0, sira = 0; const zamanlar = [];
  const setT = (f, ms) => { const id = ++sira; zamanlar.push({ id, t: now + (ms || 0), f }); return id; };
  const setI = (f, ms) => { const id = ++sira; zamanlar.push({ id, t: now + ms, f, ms }); return id; };
  const clr = (id) => { const i = zamanlar.findIndex((z) => z.id === id); if (i >= 0) zamanlar.splice(i, 1); };
  const pcler = [];
  class PC {
    constructor() { this.connectionState = 'new'; this.iceGatheringState = 'complete'; this.localDescription = { sdp: 'v=0 offer' }; this.dogum = now; this.kapali = false; pcler.push(this); }
    addTransceiver() {} createOffer() { return Promise.resolve({}); } setLocalDescription() { return Promise.resolve(); }
    setRemoteDescription() {
      // ilk kare gelmesi: bu bağlantı kapatılmadıysa dogum + ilkKareMs anında ontrack tetiklenir
      setT(() => { if (!this.kapali && this.ontrack) { this.connectionState = 'connected'; this.ontrack({ streams: [{}], track: {} }); } }, Math.max(0, this.dogum + ilkKareMs - now));
      return Promise.resolve();
    }
    close() { this.kapali = true; this.connectionState = 'closed'; }
  }
  const v = { currentTime: 0, paused: false, muted: true, srcObject: null, buffered: { length: 0 }, play: () => Promise.resolve(), addEventListener() {}, set onloadeddata(f) {} };
  const d = { textContent: 'Kapı' }; const yazilar = [];
  Object.defineProperty(d, 'textContent', { get() { return this._t; }, set(x) { this._t = x; yazilar.push([now, x]); } });
  const belge = {
    hidden: false, head: { appendChild() {} }, addEventListener() {},
    getElementById: (i) => (i === 'v' ? v : d),
    createElement: () => ({ muted: true, playsInline: true, srcObject: null, play: () => Promise.resolve(), requestVideoFrameCallback: (cb) => setT(cb, 100) }),
  };
  const ctx = vm.createContext({
    document: belge, location: { search: '?src=kapi' }, RTCPeerConnection: PC, MediaStream: class {}, window: {},
    fetch: () => new Promise((ok) => setT(() => ok({ ok: true, text: () => Promise.resolve(JSON.stringify({ sdp: 'v=0 answer' })) }), 50)),
    setTimeout: setT, setInterval: setI, clearTimeout: clr, clearInterval: clr, console,
  });
  ctx.window = ctx;
  new vm.Script(kod).runInContext(ctx);
  const ilerle = async (ms) => {
    const bitis = now + ms;
    while (true) {
      await tick();
      const s = zamanlar.filter((z) => z.t <= bitis).sort((a, b) => a.t - b.t)[0];
      if (!s) break;
      now = Math.max(now, s.t);
      if (s.ms) s.t = now + s.ms; else zamanlar.splice(zamanlar.indexOf(s), 1);
      try { s.f(); } catch (e) { console.log('betik hatası', e.message); }
    }
    now = bitis; await tick();
  };
  return { ilerle, pcler, v, d, yazilar, zaman: () => now, ctx };
}

let hata = 0;
const dogru = (ad, k, b) => { console.log((k ? 'GEÇTİ  ' : 'KALDI  ') + ad + (b ? ' → ' + b : '')); if (!k) hata++; };

// B1: kamera ilk kareyi 12 sn'de veriyor (uyanması yavaş): bağlantı yarıda kesilip yeniden denenmemeli, 16 sn içinde görüntü gelmeli.
{
  const s = await kur({ ilkKareMs: 12000 });
  await s.ilerle(16000);
  dogru('B1 yavaş uyanan kamera (12 sn): tek bağlantıyla 16 sn içinde görüntü', s.pcler.length === 1 && s.v.srcObject !== null, 'bağlantı sayısı=' + s.pcler.length + ', görüntü=' + (s.v.srcObject !== null));
}
// B2: bağlandıktan sonra bağlantı 'disconnected' olur ve düzelmezse 6 sn içinde yeni bağlantı kurulmalı; görüntü yazısı (Kapı) bozulmamalı.
{
  const s = await kur({ ilkKareMs: 1000 });
  await s.ilerle(3000);
  const ilk = s.pcler[0]; const yaziOnce = s.yazilar.length;
  ilk.connectionState = 'disconnected'; if (ilk.onconnectionstatechange) ilk.onconnectionstatechange();
  for (let i = 0; i < 6; i++) { s.v.currentTime += 1; await s.ilerle(1000); }
  dogru('B2 "disconnected" 6 sn içinde yeni bağlantı açar', s.pcler.length >= 2, 'bağlantı sayısı=' + s.pcler.length);
  dogru('B2 eski görüntü varken ekranda "yeniden bağlanıyor" yazısı çıkmaz', !s.yazilar.slice(yaziOnce).some((y) => /yeniden/.test(y[1])), JSON.stringify(s.yazilar.slice(yaziOnce)));
}
// B2b: 'disconnected' 2 sn sonra kendiliğinden düzelirse gereksiz yeni bağlantı açılmamalı.
{
  const s = await kur({ ilkKareMs: 1000 });
  await s.ilerle(3000);
  const ilk = s.pcler[0];
  ilk.connectionState = 'disconnected'; if (ilk.onconnectionstatechange) ilk.onconnectionstatechange();
  for (let i = 0; i < 2; i++) { s.v.currentTime += 1; await s.ilerle(1000); }
  ilk.connectionState = 'connected'; if (ilk.onconnectionstatechange) ilk.onconnectionstatechange();
  for (let i = 0; i < 6; i++) { s.v.currentTime += 1; await s.ilerle(1000); }
  dogru('B2b kısa süreli disconnected kendiliğinden düzelirse yeni bağlantı açılmaz', s.pcler.length === 1, 'bağlantı sayısı=' + s.pcler.length);
}
// B3: görüntü donarsa (currentTime ilerlemiyor) en geç 5 sn içinde yeniden bağlanmalı (şimdi 6 sn).
{
  const s = await kur({ ilkKareMs: 1000 });
  for (let i = 0; i < 6; i++) { s.v.currentTime += 1; await s.ilerle(1000); }
  const once = s.pcler.length;
  await s.ilerle(5000); // currentTime donuk
  dogru('B3 donan görüntü 5 sn içinde yeniden bağlanır', s.pcler.length > once, 'önce=' + once + ' sonra=' + s.pcler.length);
}
console.log(hata ? '\n' + hata + ' TEST KALDI' : '\nTÜM TESTLER GEÇTİ');
process.exit(hata ? 1 : 0);
