// Google Anons (Node-RED ayrı sekme): Nest hoparlörlere Türkçe sesli mesaj (yerel Cast, Google'ın "broadcast"ı değil).
//   GET  /anons/kart          Cast kartı (hazır mesajlar + yazı + hedef: Hepsi / Üst Kat / Alt Kat)
//   POST /anons/api/gonder    {metin, hedef: 'hepsi'|'ust'|'alt'}  (yalnız 192.168.1.x / iHost)
//   GET  /anons/api/hoparlorler   bulunan hoparlörler (IP değişirse ağ taranır)
// Ses: Google Translate TTS adresi; hoparlör sesi kendisi indirir. Hoparlörde çalan müzik varsa durur.
// Kullanım: node build-flow.mjs → flow.json · ilk kez POST /flow, sonra PUT /flow/<TAB> (başlık x-otomasyon-token)
// Geri alma: DELETE /flow/<TAB> + iHost UI kartı "ANONS"u sil.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const here = new URL('./', import.meta.url);
const TAB = existsSync(new URL('tab-id.txt', here)) ? readFileSync(new URL('tab-id.txt', here), 'utf8').trim() : 'ga00000000000000';
const LIBS = [{ var: 'tls', module: 'tls' }, { var: 'http', module: 'http' }, { var: 'https', module: 'https' }, { var: 'crypto', module: 'crypto' }, { var: 'fs', module: 'fs' }];

const COMMON = String.raw`
const BILINEN = { alt: '192.168.1.102', ust: '192.168.1.103' };
function eureka(ip, ms) {
  return new Promise((ok) => {
    const r = http.get({ hostname: ip, port: 8008, path: '/setup/eureka_info?params=name', timeout: ms || 2500 }, (res) => {
      let b = ''; res.setEncoding('utf8'); res.on('error', () => ok(null)); res.on('data', (c) => b += c);
      res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok(null); } });
    });
    r.on('timeout', () => r.destroy()); r.on('error', () => ok(null));
  });
}
// Google hoparlörü mü, hangi kat? (TV'ler hariç)
function tanı(ad) {
  ad = String(ad || '');
  if (/\btv\b|tv\.|televizyon/i.test(ad)) return null;
  if (!/google|speaker|asistan|nest|mini|hoparl/i.test(ad)) return null;
  return /alt/i.test(ad) ? 'alt' : 'ust';
}
async function hoparlorler(tara) {
  let h = flow.get('hoparlor') || {};
  if (!tara) {
    const ipler = Object.assign({}, BILINEN, h);
    const s = {};
    for (const k of ['ust', 'alt']) { const e = await eureka(ipler[k]); if (e && tanı(e.name) === k) s[k] = ipler[k]; }
    if (s.ust && s.alt) { flow.set('hoparlor', s); return s; }
  }
  const bulunan = {}; const ipler = [];
  for (let i = 2; i < 255; i++) ipler.push('192.168.1.' + i);
  for (let p = 0; p < ipler.length; p += 40) {
    await Promise.all(ipler.slice(p, p + 40).map(async (ip) => { const e = await eureka(ip, 1500); const k = e && tanı(e.name); if (k && !bulunan[k]) bulunan[k] = ip; }));
  }
  flow.set('hoparlor', bulunan); flow.set('taramaZamani', new Date().toISOString());
  return bulunan;
}
// ---- Cast (castv2): Default Media Receiver ile ses adresi çal ----
function varint(n) { const b = []; while (n > 127) { b.push((n & 127) | 128); n >>>= 7; } b.push(n); return Buffer.from(b); }
function str(tag, s) { const v = Buffer.from(s, 'utf8'); return Buffer.concat([Buffer.from([tag]), varint(v.length), v]); }
function paket(src, dst, ns, obj) {
  const g = Buffer.concat([Buffer.from([0x08, 0x00]), str(0x12, src), str(0x1a, dst), str(0x22, ns), Buffer.from([0x28, 0x00]), str(0x32, JSON.stringify(obj))]);
  const l = Buffer.alloc(4); l.writeUInt32BE(g.length); return Buffer.concat([l, g]);
}
function coz(buf) {
  let i = 0; const o = {};
  const rv = () => { let r = 0, s = 0, b; do { b = buf[i++]; r |= (b & 127) << s; s += 7; } while (b & 128 && i < buf.length); return r >>> 0; };
  while (i < buf.length) { const key = rv(), f = key >> 3, t = key & 7; if (t === 0) o[f] = rv(); else if (t === 2) { const l = rv(); o[f] = buf.slice(i, i + l); i += l; } else break; }
  let data = null; try { data = o[6] ? JSON.parse(o[6].toString()) : null; } catch (e) {}
  return { src: o[2] && o[2].toString(), ns: o[4] && o[4].toString(), data };
}
const NS = { con: 'urn:x-cast:com.google.cast.tp.connection', hb: 'urn:x-cast:com.google.cast.tp.heartbeat', rcv: 'urn:x-cast:com.google.cast.receiver', media: 'urn:x-cast:com.google.cast.media' };
function cal(ip, url) {
  return new Promise((ok) => {
    const S = 'sender-anons'; let rest = Buffer.alloc(0), yuklendi = false, calindi = false, bitti = false;
    const son = (sonuc) => { if (bitti) return; bitti = true; clearTimeout(zt); try { sock.destroy(); } catch (e) {} ok(sonuc); };
    const zt = setTimeout(() => son({ ok: calindi, hata: calindi ? null : 'zaman aşımı' }), 30000);
    const sock = tls.connect({ host: ip, port: 8009, rejectUnauthorized: false }, () => {
      sock.write(paket(S, 'receiver-0', NS.con, { type: 'CONNECT' }));
      sock.write(paket(S, 'receiver-0', NS.rcv, { type: 'LAUNCH', appId: 'CC1AD845', requestId: 1 }));
    });
    sock.on('error', (e) => son({ ok: false, hata: 'bağlantı: ' + e.message }));
    sock.on('data', (d) => {
      rest = Buffer.concat([rest, d]);
      while (rest.length >= 4) {
        const l = rest.readUInt32BE(0); if (rest.length < 4 + l) break;
        const m = coz(rest.slice(4, 4 + l)); rest = rest.slice(4 + l);
        const t = m.data && m.data.type;
        if (m.ns === NS.hb && t === 'PING') sock.write(paket(S, m.src, NS.hb, { type: 'PONG' }));
        if (t === 'RECEIVER_STATUS' && !yuklendi) {
          const app = ((m.data.status && m.data.status.applications) || []).find((a) => a.appId === 'CC1AD845');
          if (app && app.transportId) {
            yuklendi = true;
            sock.write(paket(S, app.transportId, NS.con, { type: 'CONNECT' }));
            sock.write(paket(S, app.transportId, NS.media, { type: 'LOAD', requestId: 2, autoplay: true, media: { contentId: url, contentType: 'audio/mpeg', streamType: 'BUFFERED', metadata: { metadataType: 0, title: 'Anons' } } }));
          }
        }
        if (t === 'MEDIA_STATUS') {
          const st = (m.data.status || [])[0];
          if (st && st.playerState === 'PLAYING') calindi = true;
          if (st && st.playerState === 'IDLE' && st.idleReason) son({ ok: st.idleReason === 'FINISHED', hata: st.idleReason === 'FINISHED' ? null : st.idleReason });
        }
        if (t === 'LOAD_FAILED' || t === 'LAUNCH_ERROR' || t === 'INVALID_REQUEST') son({ ok: false, hata: t });
      }
    });
  });
}
// Birden çok ses adresini sırayla çal (QUEUE_LOAD). Çalmaya başlayınca döner; hoparlör kuyruğu kendisi bitirir.
function calSira(ip, urls) {
  return new Promise((ok) => {
    const S = 'sender-haber'; let rest = Buffer.alloc(0), yuklendi = false, bitti = false;
    const son = (sonuc) => { if (bitti) return; bitti = true; clearTimeout(zt); try { sock.destroy(); } catch (e) {} ok(sonuc); };
    const zt = setTimeout(() => son({ ok: false, hata: 'zaman aşımı' }), 25000);
    const sock = tls.connect({ host: ip, port: 8009, rejectUnauthorized: false }, () => {
      sock.write(paket(S, 'receiver-0', NS.con, { type: 'CONNECT' }));
      sock.write(paket(S, 'receiver-0', NS.rcv, { type: 'LAUNCH', appId: 'CC1AD845', requestId: 1 }));
    });
    sock.on('error', (e) => son({ ok: false, hata: 'bağlantı: ' + e.message }));
    sock.on('data', (d) => {
      rest = Buffer.concat([rest, d]);
      while (rest.length >= 4) {
        const l = rest.readUInt32BE(0); if (rest.length < 4 + l) break;
        const m = coz(rest.slice(4, 4 + l)); rest = rest.slice(4 + l);
        const t = m.data && m.data.type;
        if (m.ns === NS.hb && t === 'PING') sock.write(paket(S, m.src, NS.hb, { type: 'PONG' }));
        if (t === 'RECEIVER_STATUS' && !yuklendi) {
          const app = ((m.data.status && m.data.status.applications) || []).find((a) => a.appId === 'CC1AD845');
          if (app && app.transportId) {
            yuklendi = true;
            sock.write(paket(S, app.transportId, NS.con, { type: 'CONNECT' }));
            sock.write(paket(S, app.transportId, NS.media, { type: 'QUEUE_LOAD', requestId: 2, startIndex: 0, repeatMode: 'REPEAT_OFF',
              items: urls.map((u) => ({ autoplay: true, preloadTime: 4, media: { contentId: u, contentType: 'audio/mpeg', streamType: 'BUFFERED', metadata: { metadataType: 0, title: 'Haberler' } } })) }));
          }
        }
        if (t === 'MEDIA_STATUS') { const st = (m.data.status || [])[0]; if (st && st.playerState === 'PLAYING') son({ ok: true }); }
        if (t === 'LOAD_FAILED' || t === 'LAUNCH_ERROR' || t === 'INVALID_REQUEST') son({ ok: false, hata: t });
      }
    });
  });
}
// Yurt içi haber kaynakları: 2 saatte bir sıradaki kaynak (İstanbul saati), boşsa/hatalıysa bir sonraki
const HABER_KAYNAK = [
  ['Google Haberler', 'news.google.com', '/rss/topics/CAAqIggKIhxDQkFTRHdvSkwyMHZNREY2Ym1OZkVnSjBjaWdBUAE?hl=tr&gl=TR&ceid=TR:tr'],
  ['TRT Haber', 'www.trthaber.com', '/turkiye_articles.rss'],
  ['Habertürk', 'www.haberturk.com', '/rss/kategori/gundem.xml'],
  ['CNN Türk', 'www.cnnturk.com', '/feed/rss/turkiye/news'],
  ['Hürriyet', 'www.hurriyet.com.tr', '/rss/gundem'],
  ['Sabah', 'www.sabah.com.tr', '/rss/gundem.xml'],
];
function rssBasliklar(k) {
  return new Promise((ok, red) => {
    const r = https.get({ hostname: k[1], path: k[2], headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 15000 }, (res) => {
      if (res.statusCode >= 300) { res.resume(); return red(new Error(k[0] + ' ' + res.statusCode)); }
      const p = []; res.on('data', (c) => p.push(c)); res.on('end', () => {
        const x = Buffer.concat(p).toString('utf8');
        const ent = (s) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/<[^>]+>/g, '');
        // "SON DAKİKA..." gibi ön ekler ve sondaki " - Kaynak" atılır; uzun başlık kısaltılır (TTS ~190 harf)
        const kisa = (s) => { s = s.replace(/^\s*(SON DAK[İI]KA|FLAŞ|SICAK GELİŞME)(\s+I\s+|\s*[.!:|…-]+\s*|\s+)/i, ''); if (s.length > 170 && s.includes(' | ')) s = s.split(' | ')[0]; if (s.length > 185) s = s.slice(0, 185).replace(/\s+\S*$/, ''); return s.replace(/\s*\|\s*/g, '. ').replace(/\.{2,}/g, '.'); };
        ok([...x.matchAll(/<item\b[^>]*>[\s\S]*?<title[^>]*>([\s\S]*?)<\/title>/g)].map((m) => kisa(ent(m[1]).replace(/\s+-\s+[^-]{2,40}$/, '').replace(/\s+/g, ' ').trim())).filter((t) => t.length > 8));
      });
    });
    r.on('timeout', () => r.destroy(new Error(k[0] + ' cevap vermedi'))); r.on('error', red);
  });
}
// En çok n yeni başlık (bütçe dolana dek): son 24 saatte okunanlar atlanır (bellek: ctx 'anonsSoylenen')
async function haberler(n, ctx, kuru, butce) { // butce: başlıkların toplam harf sınırı (~600 harf ≈ 1 dk konuşma)
  const sira = Math.floor((Date.now() + 3 * 3600 * 1000) / 7200000) % HABER_KAYNAK.length;
  const an = (t) => t.toLocaleLowerCase('tr-TR').replace(/[^a-zçğıöşü0-9]/g, '').slice(0, 60);
  const simdi = Date.now(), soy = (ctx && ctx.get('anonsSoylenen')) || {};
  for (const k in soy) if (simdi - soy[k] > 24 * 3600 * 1000) delete soy[k];
  for (let i = 0; i < HABER_KAYNAK.length; i++) {
    const k = HABER_KAYNAK[(sira + i) % HABER_KAYNAK.length];
    let l; try { l = await rssBasliklar(k); } catch (e) { continue; }
    const gor = new Set(), yeni = []; let toplam = 0;
    for (const t of l) { const a = an(t); if (!a || soy[a] || gor.has(a)) continue; if (butce && yeni.length >= 3 && toplam + t.length > butce) continue; gor.add(a); yeni.push(t); toplam += t.length; if (yeni.length >= n || (butce && toplam >= butce - 60)) break; }
    if (yeni.length >= Math.min(3, n)) {
      if (!kuru && ctx) { yeni.forEach((t) => { soy[an(t)] = simdi; }); ctx.set('anonsSoylenen', soy); }
      return { kaynak: k[0], l: yeni };
    }
  }
  return { kaynak: null, l: [] };
}
// Bugünün tarihi (İstanbul) ve hava durumu (Open-Meteo, ev konumu 40.9/29.3) → okunacak cümleler
function girisCumleleri() {
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const GUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const t = new Date(Date.now() + 3 * 3600 * 1000);
  const tarih = 'Bugün ' + t.getUTCDate() + ' ' + AY[t.getUTCMonth()] + ' ' + t.getUTCFullYear() + ', ' + GUN[t.getUTCDay()] + '. Saat ' + t.getUTCHours() + ':' + String(t.getUTCMinutes()).padStart(2, '0') + '.';
  const HAVA = { 0: 'açık', 1: 'çoğunlukla açık', 2: 'parçalı bulutlu', 3: 'kapalı', 45: 'sisli', 48: 'sisli', 51: 'çiseliyor', 53: 'çiseliyor', 55: 'çiseliyor', 56: 'dondurucu çisenti var', 57: 'dondurucu çisenti var',
    61: 'hafif yağmurlu', 63: 'yağmurlu', 65: 'şiddetli yağmurlu', 66: 'dondurucu yağmurlu', 67: 'dondurucu yağmurlu', 71: 'hafif kar yağışlı', 73: 'kar yağışlı', 75: 'yoğun kar yağışlı', 77: 'kar taneli',
    80: 'sağanak yağışlı', 81: 'sağanak yağışlı', 82: 'şiddetli sağanak yağışlı', 85: 'kar sağanaklı', 86: 'kar sağanaklı', 95: 'gök gürültülü fırtınalı', 96: 'dolu ve fırtınalı', 99: 'dolu ve fırtınalı' };
  return new Promise((ok) => {
    const r = https.get({ hostname: 'api.open-meteo.com', path: '/v1/forecast?latitude=40.9&longitude=29.3&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Europe%2FIstanbul&forecast_days=1', timeout: 10000 }, (res) => {
      const p = []; res.on('data', (c) => p.push(c)); res.on('end', () => {
        try {
          const j = JSON.parse(Buffer.concat(p).toString('utf8')); const c = j.current, d = j.daily;
          const durum = HAVA[c.weather_code];
          let hava = 'Hava şu an ' + (durum ? durum + ', ' : '') + Math.round(c.temperature_2m) + ' derece. Gün içinde en yüksek ' + Math.round(d.temperature_2m_max[0]) + ', en düşük ' + Math.round(d.temperature_2m_min[0]) + ' derece.';
          const y = d.precipitation_probability_max && d.precipitation_probability_max[0];
          if (y != null && y >= 20) hava += ' Yağış ihtimali yüzde ' + y + '.';
          ok([tarih, hava, 'Yurttan haberler.']);
        } catch (e) { ok([tarih, 'Yurttan haberler.']); }
      });
    });
    r.on('timeout', () => r.destroy()); r.on('error', () => ok([tarih, 'Yurttan haberler.']));
  });
}
const tts = (s) => 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=tr&q=' + encodeURIComponent(s.slice(0, 190));
const yerelMi = (msg) => /^(127\.0\.0\.1|::1|192\.168\.1\.\d+)$/.test(String((msg.req && (msg.req.ip || (msg.req.socket && msg.req.socket.remoteAddress))) || '').replace(/^::ffff:/, ''));
msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' };
`;

// ---- Müzik: YouTube arama + YouTube Music (Cast 2DB7CC49) + YouTube lounge (MDX) ile çalma ----
const MUZIK = COMMON + String.raw`
const YTM = '2DB7CC49';
const NS2 = Object.assign({ mdx: 'urn:x-cast:com.google.youtube.mdx', med: 'urn:x-cast:com.google.cast.media' }, NS);
function hreq(method, url, govde, basliklar, ms) {
  return new Promise((ok, red) => {
    const u = new URL(url); const h = Object.assign({ 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36', 'Accept-Language': 'tr-TR,tr;q=0.9', Cookie: 'SOCS=CAI; CONSENT=YES+' }, basliklar || {});
    if (govde != null) h['Content-Length'] = Buffer.byteLength(govde);
    // Açık tutulan bağlantılar (keep-alive): YouTube'a her istekte yeniden DNS + TLS kurulmaz
    let ajan = global.get('httpsAjan'); if (!ajan) { ajan = new https.Agent({ keepAlive: true, keepAliveMsecs: 30000, maxSockets: 6 }); global.set('httpsAjan', ajan); }
    const r = https.request({ hostname: u.hostname, path: u.pathname + u.search, method, headers: h, timeout: ms || 15000, agent: ajan }, (res) => {
      const p = []; res.on('data', (c) => p.push(c)); res.on('end', () => ok({ status: res.statusCode, body: Buffer.concat(p).toString('utf8') }));
    });
    r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); r.on('error', red); if (govde != null) r.write(govde); r.end();
  });
}
const form = (o) => Object.entries(o).map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
async function ara(q) {
  const link = /(?:v=|youtu\.be\/|shorts\/)([\w-]{11})/.exec(q);
  let vid = link && link[1];
  if (!vid) { const r = await hreq('GET', 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) + '&hl=tr&gl=TR'); const m = /"videoId":"([\w-]{11})"/.exec(r.body); vid = m && m[1]; }
  if (!vid) return null;
  let baslik = q;
  try { baslik = JSON.parse((await hreq('GET', 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + vid))).body).title || q; } catch (e) {}
  return { id: vid, baslik };
}
// Cast bağlantısı: yaz / bekle / kapat
function castBag(ip) {
  return new Promise((ok, red) => {
    const S = 'sender-muzik'; let rest = Buffer.alloc(0); const dinle = [];
    const yaz = (dst, ns, o) => sock.write(paket(S, dst, ns, o));
    const bekle = (f, ms) => new Promise((o, r) => { const x = { f, o, r }; dinle.push(x); setTimeout(() => { const i = dinle.indexOf(x); if (i >= 0) { dinle.splice(i, 1); r(new Error('hoparlör cevap vermedi')); } }, ms || 15000); });
    const sock = tls.connect({ host: ip, port: 8009, rejectUnauthorized: false, timeout: 20000 }, () => { yaz('receiver-0', NS2.con, { type: 'CONNECT' }); ok({ yaz, bekle, sock, kapat: () => sock.destroy() }); });
    sock.on('error', (e) => { red(e); dinle.splice(0).forEach((x) => x.r(e)); });
    sock.on('data', (d) => {
      rest = Buffer.concat([rest, d]);
      while (rest.length >= 4) {
        const l = rest.readUInt32BE(0); if (rest.length < 4 + l) break;
        const m = coz(rest.slice(4, 4 + l)); rest = rest.slice(4 + l);
        if (m.ns === NS2.hb && m.data && m.data.type === 'PING') yaz(m.src, NS2.hb, { type: 'PONG' });
        for (const x of dinle.slice()) { let e = false; try { e = x.f(m); } catch (er) {} if (e) { dinle.splice(dinle.indexOf(x), 1); x.o(m); } }
      }
    });
  });
}
const rs = (m) => m.data && m.data.type === 'RECEIVER_STATUS';
// 2026-12-01: kalıcı bağlantı. Hoparlöre TLS bağlantısı açık tutulur (5 sn'de bir PING), her komutta yeniden kurulmaz.
function kalici(ip) {
  const K = global.get('castKalici') || {}; let x = K[ip];
  if (x && !x.kapali) return x.hazir;
  x = { kapali: false, tr: {} };
  x.hazir = castBag(ip).then((c) => {
    x.c = c; c.sock.setTimeout(0);
    c.sock.on('close', () => { x.kapali = true; clearInterval(x.t); });
    x.t = setInterval(() => { try { c.yaz('receiver-0', NS2.hb, { type: 'PING' }); } catch (e) { x.kapali = true; } }, 5000);
    c.uygulama = (tid) => { if (!x.tr[tid]) { c.yaz(tid, NS2.con, { type: 'CONNECT' }); x.tr[tid] = 1; } };
    c.kapat = () => {};
    return c;
  }, (e) => { x.kapali = true; throw e; });
  K[ip] = x; global.set('castKalici', K); return x.hazir;
}
function kaliciAt(ip) { const K = global.get('castKalici') || {}; const x = K[ip]; if (x) { x.kapali = true; clearInterval(x.t); try { x.c && x.c.sock.destroy(); } catch (e) {} } }
// Bağlantı kopuksa bir kez yeniden kurup dener
async function bagla(ip, f) { try { return await f(await kalici(ip)); } catch (e) { kaliciAt(ip); return f(await kalici(ip)); } }
async function alici(ip) { return bagla(ip, async (c) => { c.yaz('receiver-0', NS2.rcv, { type: 'GET_STATUS', requestId: 1 }); return (await c.bekle(rs, 4000)).data.status; }); }
// Çalan şarkının Cast medya durumu: konum, süre, ad, sanatçı (YouTube Music alıcısı media ad alanını destekliyor)
async function medya(ip, f) {
  return bagla(ip, async (c) => {
    c.yaz('receiver-0', NS2.rcv, { type: 'GET_STATUS', requestId: 1 });
    const st = (await c.bekle(rs, 4000)).data.status;
    const a = (st.applications || []).find((x) => x.appId === YTM && x.transportId);
    if (!a) return { st, m: null };
    c.uygulama(a.transportId);
    c.yaz(a.transportId, NS2.med, { type: 'GET_STATUS', requestId: 2 });
    const ms = await c.bekle((m) => m.ns === NS2.med && m.data && m.data.type === 'MEDIA_STATUS' && (m.data.status || []).length, 4000).catch(() => null);
    const m = ms && (ms.data.status || [])[0] || null;
    if (m && f) await f(c, a, m);
    return { st, m };
  });
}
// "Sanatçı - Şarkı (Official Video)" → { sanatci, sarki }; yoksa sanatçı = alt başlık (kanal)
function adAyir(t, alt) {
  const tem = (s) => String(s || '').replace(/\s*[(\[][^)\]]*(official|video|lyric|audio|klip|clip|hd|4k|remaster|söz)[^)\]]*[)\]]/gi, '').replace(/\s*[-|]\s*$/, '').trim();
  const p = String(t || '').split(/\s+[-–—]\s+/);
  if (p.length >= 2) return { sanatci: tem(p[0]), sarki: tem(p.slice(1).join(' - ')) || tem(t) };
  return { sanatci: String(alt || '').replace(/\s*-\s*Topic$/i, '').trim(), sarki: tem(t) };
}
async function screenAl(ip) {
  const c = await castBag(ip);
  try {
    c.yaz('receiver-0', NS2.rcv, { type: 'LAUNCH', appId: YTM, requestId: 1 });
    const m = await c.bekle((m) => (m.data && m.data.type === 'LAUNCH_ERROR') || (rs(m) && (m.data.status.applications || []).some((a) => a.appId === YTM && a.transportId)), 25000);
    if (m.data.type === 'LAUNCH_ERROR') throw new Error('YouTube Music açılamadı');
    const app = m.data.status.applications.find((a) => a.appId === YTM);
    c.yaz(app.transportId, NS2.con, { type: 'CONNECT' });
    c.yaz(app.transportId, NS2.mdx, { type: 'getMdxSessionStatus' });
    const s = await c.bekle((m) => m.ns === NS2.mdx && m.data && m.data.data && m.data.data.screenId, 15000);
    return s.data.data.screenId;
  } finally { c.kapat(); }
}
async function loungeBagla(kat, screenId) {
  const t = JSON.parse((await hreq('POST', 'https://www.youtube.com/api/lounge/pairing/get_lounge_token_batch', form({ screen_ids: screenId }), { 'Content-Type': 'application/x-www-form-urlencoded' })).body);
  const tok = t.screens[0].loungeToken;
  const s = { screenId, tok, rid: Math.floor(Math.random() * 9000) + 1000, ofs: 0, id: crypto.randomUUID() };
  const b = await hreq('POST', 'https://www.youtube.com/api/lounge/bc/bind?' + form({ RID: s.rid++, VER: 8, CVER: 1 }),
    form({ device: 'REMOTE_CONTROL', id: s.id, name: 'Ev', 'mdx-version': 3, pairing_type: 'cast', app: 'android-music-6.42.52', theme: 'm' }),
    { 'Content-Type': 'application/x-www-form-urlencoded', 'X-YouTube-LoungeId-Token': tok });
  const gs = /"S","(.*?)"\]/.exec(b.body), sc = /"c","(.*?)",/.exec(b.body);
  if (!gs || !sc) throw new Error('YouTube bağlantısı kurulamadı');
  s.sid = sc[1]; s.gs = gs[1]; s.son = Date.now(); flow.set('lounge_' + kat, s); return s;
}
async function loungeYolla(kat, veri) {
  const iz = []; global.set('loungeIz', iz); let t = Date.now();
  for (let deneme = 0; deneme < 2; deneme++) {
    let s = flow.get('lounge_' + kat);
    // YouTube oturumu ~1 dk boşta kalınca düşüyor: 40 sn'den eskiyse önce yeniden bağlan (başarısız deneme beklenmesin)
    if (s && deneme === 0 && Date.now() - (s.son || 0) > 40000) { s = await loungeBagla(kat, s.screenId); iz.push('tazele ' + (Date.now() - t)); t = Date.now(); }
    else if (!s || deneme === 1) { if (!s) throw new Error('çalan şarkı yok'); s = await loungeBagla(kat, s.screenId); iz.push('bagla ' + (Date.now() - t)); t = Date.now(); }
    const govde = Object.assign({ count: 1, ofs: s.ofs++ }, veri);
    const r = await hreq('POST', 'https://www.youtube.com/api/lounge/bc/bind?' + form({ SID: s.sid, gsessionid: s.gs, RID: s.rid++, VER: 8, CVER: 1 }), form(govde),
      { 'Content-Type': 'application/x-www-form-urlencoded', 'X-YouTube-LoungeId-Token': s.tok });
    flow.set('lounge_' + kat, s);
    iz.push('yolla ' + r.status + ' ' + (Date.now() - t)); t = Date.now();
    if (r.status === 200) { s.son = Date.now(); flow.set('lounge_' + kat, s); return true; }
  }
  throw new Error('YouTube komutu gitmedi');
}
async function hoparlorIp(kat) { let h = await hoparlorler(false); if (!h[kat]) h = await hoparlorler(true); if (!h[kat]) throw new Error('hoparlör bulunamadı'); return h[kat]; }
const katlar = (h) => (h === 'alt' ? ['alt'] : h === 'ust' ? ['ust'] : ['ust', 'alt']);
// Tek hoparlöre şarkı başlat
async function katCal(k, v) {
  const ip = await hoparlorIp(k);
  const screenId = await screenAl(ip);
  await loungeBagla(k, screenId);
  await loungeYolla(k, { req0__sc: 'setPlaylist', req0_videoId: v.id, req0_currentTime: 0, req0_currentIndex: -1, req0_audioOnly: 'false', req0_params: '', req0_playerParams: '', req0_listId: '', req0_prioritizeMobileSenderPlaybackStateOnConnection: 'true' });
  flow.set('calan_' + k, { baslik: v.baslik, id: v.id, zaman: Date.now(), duraklatildi: false });
}
async function katKomut(k, komut, deger) {
  const ip = await hoparlorIp(k);
  if (komut === 'ses+' || komut === 'ses-') {
    const st = await alici(ip); const l = Math.max(0, Math.min(1, Math.round(((st.volume && st.volume.level) || 0) * 20 + (komut === 'ses+' ? 1 : -1)) / 20));
    await bagla(ip, async (c) => { c.yaz('receiver-0', NS2.rcv, { type: 'SET_VOLUME', volume: { level: l }, requestId: 5 }); await c.bekle(rs, 4000); });
    return { ses: Math.round(l * 100) };
  }
  if (komut === 'dur') {
    const st = await alici(ip); const a = (st.applications || []).find((x) => !x.isIdleScreen);
    if (a) await bagla(ip, async (c) => { c.yaz('receiver-0', NS2.rcv, { type: 'STOP', sessionId: a.sessionId, requestId: 6 }); await c.bekle(rs, 4000); });
    flow.set('calan_' + k, null); flow.set('lounge_' + k, null); return {};
  }
  if (komut === 'ileri' || komut === 'geri' || komut === 'konum') {
    let yeni = null;
    await medya(ip, async (c, a, m) => {
      const sure = (m.media && m.media.duration) || 0;
      yeni = komut === 'konum' ? Number(deger) : (m.currentTime || 0) + (komut === 'ileri' ? 10 : -10);
      yeni = Math.max(0, Math.min(sure ? sure - 1 : yeni, yeni || 0));
      c.yaz(a.transportId, NS2.med, { type: 'SEEK', mediaSessionId: m.mediaSessionId, currentTime: yeni, requestId: 7 });
      await c.bekle((x) => x.ns === NS2.med && x.data && x.data.type === 'MEDIA_STATUS', 6000).catch(() => null);
    });
    if (yeni == null) throw new Error('çalan şarkı yok');
    return { konum: Math.round(yeni) };
  }
  if (komut === 'onceki') {
    let oldu = false;
    await medya(ip, async (c, a, m) => {
      c.yaz(a.transportId, NS2.med, { type: 'QUEUE_UPDATE', mediaSessionId: m.mediaSessionId, jump: -1, requestId: 8 });
      const x = await c.bekle((x) => x.ns === NS2.med && x.data && /MEDIA_STATUS|INVALID|ERROR/.test(x.data.type), 6000).catch(() => null);
      oldu = !!(x && x.data.type === 'MEDIA_STATUS');
    });
    if (!oldu) throw new Error('önceki şarkıya geçilemedi');
    const c = flow.get('calan_' + k); if (c) { c.baslik = 'Önceki şarkı'; c.duraklatildi = false; flow.set('calan_' + k, c); }
    return {};
  }
  if (['duraklat', 'devam', 'sonraki'].includes(komut)) {
    // Not (2026-12-01): YouTube Music alıcısı Cast PLAY/PAUSE komutunu yok sayıyor (denendi) → YouTube (lounge) yolu.
    const t0 = Date.now(); await loungeYolla(k, { req0__sc: komut === 'duraklat' ? 'pause' : komut === 'devam' ? 'play' : komut === 'onceki' ? 'previous' : 'next' });
    const c = flow.get('calan_' + k); if (c) { c.duraklatildi = komut === 'duraklat'; if (komut === 'sonraki' || komut === 'onceki') c.baslik = komut === 'onceki' ? 'Önceki şarkı' : 'Sıradaki şarkı'; flow.set('calan_' + k, c); }
    return { iz: (global.get('loungeIz') || []).join(', ') + ' toplam ' + (Date.now() - t0) };
  }
  throw new Error('bilinmeyen komut');
}
// Birden çok hoparlörde aynı anda; en az biri olursa ok
async function hepsinde(ks, fn) {
  const s = await Promise.all(ks.map((k) => fn(k).then((r) => Object.assign({ kat: k, ok: true }, r || {}), (e) => ({ kat: k, ok: false, hata: String(e.message || e).slice(0, 60) }))));
  const iyi = s.filter((x) => x.ok);
  return { ok: iyi.length > 0, sonuc: s, hata: iyi.length ? null : s.map((x) => x.hata).join(' / ') };
}
`;

let i = 0; const id = () => 'ga' + TAB.slice(0, 4) + String(++i).padStart(10, '0');
const nodes = [];
const add = (o) => { o.id ??= id(); o.z = TAB; nodes.push(o); return o.id; };
const jsonRes = (y) => add({ type: 'http response', name: 'json', statusCode: '', headers: {}, x: 680, y, wires: [] });

// 1) Gönder
{
  const res = jsonRes(60);
  const fn = add({ type: 'function', name: 'anons gönder', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 60, wires: [[res]], func: COMMON + String.raw`
if (!yerelMi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'izin yok' }; return msg; }
const b = msg.payload || {};
const metin = String(b.metin || '').replace(/\s+/g, ' ').trim().slice(0, 180);
const hedef = ['ust', 'alt'].includes(b.hedef) ? b.hedef : 'hepsi';
if (!metin) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'mesaj boş' }; return msg; }
if (flow.get('mesgul') && Date.now() - flow.get('mesgul') < 40000) { msg.statusCode = 429; msg.payload = { ok: false, hata: 'önceki anons sürüyor' }; return msg; }
flow.set('mesgul', Date.now());
try {
  const url = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=tr&q=' + encodeURIComponent(metin);
  let h = await hoparlorler(false);
  let hedefler = hedef === 'hepsi' ? ['ust', 'alt'] : [hedef];
  if (hedefler.some((k) => !h[k])) h = await hoparlorler(true);
  const sonuc = await Promise.all(hedefler.map(async (k) => h[k] ? Object.assign({ kat: k, ip: h[k] }, await cal(h[k], url)) : { kat: k, ok: false, hata: 'hoparlör bulunamadı' }));
  msg.payload = { ok: sonuc.every((s) => s.ok), sonuc };
  const g = flow.get('gunluk') || []; g.unshift({ zaman: new Date().toISOString(), metin, hedef, sonuc: sonuc.map((s) => s.kat + ':' + (s.ok ? 'ok' : s.hata)).join(' ') }); flow.set('gunluk', g.slice(0, 20));
  node.status({ fill: msg.payload.ok ? 'green' : 'red', shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + ' ' + metin.slice(0, 25) });
} catch (e) { msg.statusCode = 502; msg.payload = { ok: false, hata: String(e.message || e) }; }
finally { flow.set('mesgul', 0); }
return msg;` });
  add({ type: 'http in', name: 'POST /anons/api/gonder', url: '/anons/api/gonder', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 60, wires: [[fn]] });
}
// 1b) Haberler: POST /anons/api/haber {hedef} → ilk 5 başlığı sırayla okut
{
  const res = jsonRes(100);
  const fn = add({ type: 'function', name: 'haberleri oku', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 100, wires: [[res]], func: COMMON + String.raw`
if (!yerelMi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'izin yok' }; return msg; }
const b = msg.payload || {};
const hedef = ['ust', 'alt'].includes(b.hedef) ? b.hedef : 'hepsi';
try {
  const [hb, giris] = await Promise.all([haberler(12, global, !!b.kuru, 600), girisCumleleri()]);
  const l = hb.l;
  if (!l.length) throw new Error('haber bulunamadı');
  const urls = giris.concat(l).map(tts);
  if (b.kuru) { msg.payload = { ok: true, kuru: true, kaynak: hb.kaynak, adet: l.length, metin: giris.concat(l) }; return msg; } // deneme: çalmadan metni döndür
  let h = await hoparlorler(false);
  const hedefler = hedef === 'hepsi' ? ['ust', 'alt'] : [hedef];
  if (hedefler.some((k) => !h[k])) h = await hoparlorler(true);
  const sonuc = await Promise.all(hedefler.map(async (k) => h[k] ? Object.assign({ kat: k }, await calSira(h[k], urls)) : { kat: k, ok: false, hata: 'hoparlör bulunamadı' }));
  msg.payload = { ok: sonuc.some((s) => s.ok), sonuc, kaynak: hb.kaynak, adet: l.length, metin: giris.concat(l) };
  node.status({ fill: msg.payload.ok ? 'green' : 'red', shape: 'dot', text: new Date().toLocaleTimeString('tr-TR') + ' ' + hb.kaynak + ' ' + l.length + ' haber' });
} catch (e) { msg.statusCode = 502; msg.payload = { ok: false, hata: String(e.message || e).slice(0, 80) }; }
return msg;` });
  add({ type: 'http in', name: 'POST /anons/api/haber', url: '/anons/api/haber', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 100, wires: [[fn]] });
}
// 2) Hoparlörler + günlük
{
  const res = jsonRes(140);
  const fn = add({ type: 'function', name: 'hoparlörler', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 140, wires: [[res]], func: COMMON + String.raw`
const tara = msg.req && msg.req.query && msg.req.query.tara === '1';
msg.payload = { hoparlor: await hoparlorler(tara), taramaZamani: flow.get('taramaZamani') || null, gunluk: flow.get('gunluk') || [] };
return msg;` });
  add({ type: 'http in', name: 'GET /anons/api/hoparlorler', url: '/anons/api/hoparlorler', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 140, wires: [[fn]] });
}
// 3) Kart sayfası
{
  const html = readFileSync(new URL('kart.html', here), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 680, y: 220, wires: [] });
  const fn = add({ type: 'function', name: 'kart sayfası', outputs: 1, x: 400, y: 220, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /anons/kart', url: '/anons/kart', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 220, wires: [[fn]] });
  // Telefon kısayolu: aynı sayfa, tam ekran görünüm (Safari Paylaş → Ana Ekrana Ekle)
  const tel = html.replace('<html lang="tr">', '<html lang="tr" class="tel">');
  const fnT = add({ type: 'function', name: 'telefon sayfası', outputs: 1, x: 400, y: 260, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(tel) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /anons', url: '/anons', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 260, wires: [[fnT]] });
  const png = readFileSync(new URL('ikon.png', here)).toString('base64');
  const resP = add({ type: 'http response', name: 'png', statusCode: '200', headers: { 'content-type': 'image/png', 'cache-control': 'max-age=86400' }, x: 680, y: 420, wires: [] });
  const fnP = add({ type: 'function', name: 'simge png', outputs: 1, x: 400, y: 420, wires: [[resP]], func: 'msg.payload = Buffer.from(' + JSON.stringify(png) + ", 'base64');\nreturn msg;" });
  add({ type: 'http in', name: 'GET /anons/ikon.png', url: '/anons/ikon.png', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 420, wires: [[fnP]] });
}
// 5) Müzik: çal / komut / durum / kart + telefon sayfası + simge
{
  const res = jsonRes(500);
  const fn = add({ type: 'function', name: 'müzik çal', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 500, wires: [[res]], func: MUZIK + String.raw`
if (!yerelMi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'izin yok' }; return msg; }
const b = msg.payload || {}; const ks = katlar(b.hedef);
try {
  let v = b.id && /^[\w-]{11}$/.test(b.id) ? { id: b.id, baslik: String(b.baslik || '').slice(0, 120) } : null;
  if (!v && b.radyo) {
    // Tek düğme: Türkçe pop radyosu — rastgele bir arama, ilk sonuçlardan rastgele bir şarkı; YouTube Music benzerleriyle sürdürür
    const TOHUM = ['türkçe pop hit şarkılar', 'en çok dinlenen türkçe şarkılar', 'türkçe pop 2026', 'türkçe pop yeni çıkan şarkılar', 'türkçe pop aşk şarkıları'];
    const q = TOHUM[Math.floor(Math.random() * TOHUM.length)];
    const r = await hreq('GET', 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) + '&hl=tr&gl=TR');
    const idler = [...new Set((r.body.match(/"videoId":"([\w-]{11})"/g) || []).map((s) => s.slice(11, 22)))].slice(0, 8);
    const son = (flow.get('son') || []).map((s) => s.id);
    const aday = idler.filter((x) => !son.includes(x)); const sec = (aday.length ? aday : idler)[Math.floor(Math.random() * (aday.length || idler.length))];
    if (sec) { v = { id: sec, baslik: 'YouTube Music' }; try { v.baslik = JSON.parse((await hreq('GET', 'https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + sec))).body).title || v.baslik; } catch (e) {} }
  }
  if (!v) { const q = String(b.ara || '').trim().slice(0, 120); if (!q) throw new Error('aranacak bir şey yazın'); v = await ara(q); }
  if (!v) throw new Error('bulunamadı');
  const s = await hepsinde(ks, (k) => katCal(k, v));
  const son = (flow.get('son') || []).filter((x) => x.id !== v.id); son.unshift({ id: v.id, baslik: v.baslik }); flow.set('son', son.slice(0, 6));
  node.status({ fill: s.ok ? 'green' : 'red', shape: 'dot', text: ks.join('+') + ': ' + v.baslik.slice(0, 30) });
  msg.payload = Object.assign(s, { baslik: v.baslik });
} catch (e) { msg.payload = { ok: false, hata: String(e.message || e).slice(0, 80) }; }
return msg;` });
  add({ type: 'http in', name: 'POST /muzik/api/cal', url: '/muzik/api/cal', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 500, wires: [[fn]] });
}
{
  const res = jsonRes(560);
  const fn = add({ type: 'function', name: 'müzik komutu', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 560, wires: [[res]], func: MUZIK + String.raw`
if (!yerelMi(msg)) { msg.statusCode = 403; msg.payload = { ok: false, hata: 'izin yok' }; return msg; }
const b = msg.payload || {}; const komut = String(b.komut || '');
try {
  if (!['ses+', 'ses-', 'dur', 'duraklat', 'devam', 'sonraki', 'onceki', 'ileri', 'geri', 'konum'].includes(komut)) { msg.statusCode = 400; msg.payload = { ok: false, hata: 'bilinmeyen komut' }; return msg; }
  // "hepsi": duraklat/devam/sonraki yalnız çalan hoparlörlere
  let ks = katlar(b.hedef);
  if (ks.length > 1 && ['duraklat', 'devam', 'sonraki', 'onceki', 'ileri', 'geri', 'konum'].includes(komut)) { const c = ks.filter((k) => flow.get('lounge_' + k)); if (c.length) ks = c; }
  const s = await hepsinde(ks, (k) => katKomut(k, komut, b.deger));
  const ses = s.sonuc.find((x) => x.ses != null);
  msg.payload = Object.assign(s, ses ? { ses: ses.ses } : {});
} catch (e) { msg.payload = { ok: false, hata: String(e.message || e).slice(0, 80) }; }
return msg;` });
  add({ type: 'http in', name: 'POST /muzik/api/komut', url: '/muzik/api/komut', method: 'post', upload: false, swaggerDoc: '', x: 160, y: 560, wires: [[fn]] });
}
{
  const res = jsonRes(620);
  const fn = add({ type: 'function', name: 'müzik durumu', libs: LIBS, outputs: 1, timeout: 0, x: 400, y: 620, wires: [[res]], func: MUZIK + String.raw`
// YouTube bağlantısını sıcak tut (müzik açıkken 20 sn'de bir küçük istek): duraklat/devam tuşu yeni TLS beklemesin
if ((flow.get('calan_ust') || flow.get('calan_alt')) && Date.now() - (global.get('ytSicak') || 0) > 20000) { global.set('ytSicak', Date.now()); hreq('GET', 'https://www.youtube.com/generate_204', null, null, 5000).catch(() => {});
  // YouTube oturumu 30 sn'den eskiyse arkada yenile (tuşa basınca bekleme olmasın)
  for (const k of ['ust', 'alt']) { const l = flow.get('lounge_' + k); if (l && flow.get('calan_' + k) && Date.now() - (l.son || 0) > 30000) loungeBagla(k, l.screenId).catch(() => {}); }
}
async function katDurum(k) {
  const d = { kat: k };
  try {
    const ip = await hoparlorIp(k); const { st, m } = await medya(ip);
    const a = (st.applications || []).find((x) => !x.isIdleScreen);
    d.ses = st.volume ? Math.round(st.volume.level * 100) : null;
    d.uygulama = a ? a.displayName : null;
    const c = flow.get('calan_' + k);
    d.acik = !!(a && a.appId === YTM);
    if (!d.acik && c) flow.set('calan_' + k, null);
    if (d.acik && c) { d.baslik = c.baslik; d.duraklatildi = !!c.duraklatildi; }
    if (d.acik && m) {
      const md = (m.media && m.media.metadata) || {};
      if (md.title) { d.baslik = md.title; Object.assign(d, adAyir(md.title, md.subtitle)); }
      d.konum = Math.round(m.currentTime || 0); d.sure = Math.round((m.media && m.media.duration) || 0);
      d.duraklatildi = m.playerState === 'PAUSED';
      d.resim = md.images && md.images.length ? md.images[md.images.length - 1].url : null;
    }
  } catch (e) { d.hata = String(e.message || e).slice(0, 60); }
  return d;
}
const h = msg.req.query && msg.req.query.h;
const l = await Promise.all(katlar(h).map(katDurum));
let d = l[0];
if (l.length > 1) { const c = l.find((x) => x.acik) || l[0]; d = Object.assign({}, c, { acik: l.some((x) => x.acik), duraklatildi: l.filter((x) => x.acik).every((x) => x.duraklatildi), katlar: l }); }
msg.payload = { durum: d, son: flow.get('son') || [] };
return msg;` });
  add({ type: 'http in', name: 'GET /muzik/api/durum', url: '/muzik/api/durum', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 620, wires: [[fn]] });
}
{
  const html = readFileSync(new URL('muzik.html', here), 'utf8');
  const res = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 680, y: 680, wires: [] });
  const fn = add({ type: 'function', name: 'müzik kartı', outputs: 1, x: 400, y: 680, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(html) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /muzik/kart', url: '/muzik/kart', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 680, wires: [[fn]] });
  const tel = html.replace('<html lang="tr">', '<html lang="tr" class="tel">');
  const fnT = add({ type: 'function', name: 'müzik telefon', outputs: 1, x: 400, y: 720, wires: [[res]], func: 'msg.payload = ' + JSON.stringify(tel) + ';\nreturn msg;' });
  add({ type: 'http in', name: 'GET /muzik', url: '/muzik', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 720, wires: [[fnT]] });
  const png = readFileSync(new URL('muzik-ikon.png', here)).toString('base64');
  const resP = add({ type: 'http response', name: 'png', statusCode: '200', headers: { 'content-type': 'image/png', 'cache-control': 'max-age=86400' }, x: 680, y: 760, wires: [] });
  const fnP = add({ type: 'function', name: 'müzik simge', outputs: 1, x: 400, y: 760, wires: [[resP]], func: 'msg.payload = Buffer.from(' + JSON.stringify(png) + ", 'base64');\nreturn msg;" });
  add({ type: 'http in', name: 'GET /muzik/ikon.png', url: '/muzik/ikon.png', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 760, wires: [[fnP]] });
}
// 4) iHost UI kartları "ANONS" ve "MÜZİK" (bir kez; aynı adresli kart varsa yenisini açmaz)
{
  const fn = add({ type: 'function', name: 'Cast kartı oluştur', libs: LIBS, outputs: 0, x: 400, y: 300, wires: [], func: String.raw`
const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
const cagir = (method, govde) => new Promise((ok, red) => {
  const s = govde ? JSON.stringify(govde) : null;
  const r = http.request({ hostname: '192.168.1.112', port: 80, path: '/open-api/v1/rest/ui/cards', method, timeout: 15000,
    headers: Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, s ? { 'Content-Length': Buffer.byteLength(s) } : {}) }, (res) => {
    let b = ''; res.on('data', (d) => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ ham: b.slice(0, 200) }); } });
  });
  r.on('error', red); r.on('timeout', () => r.destroy(new Error('zaman aşımı'))); if (s) r.write(s); r.end();
});
const liste = await cagir('GET');
const kartlar = (liste && liste.data && (liste.data.card_list || liste.data.cards || liste.data)) || [];
const sonuc = {};
for (const [ad, yol] of [['ANONS', '/anons/kart'], ['MÜZİK', '/muzik/kart']]) {
  const SRC = 'http://192.168.1.112:1880' + yol;
  const k = (Array.isArray(kartlar) ? kartlar : []).find((x) => JSON.stringify(x).includes(yol + '"'));
  if (k) { sonuc[ad] = { durum: 'zaten var', id: k.id || k.card_id }; continue; }
  const r = await cagir('POST', { label: ad,
    web_settings: { default: '2×1', dimensions: [{ size: '2×1', src: SRC }, { size: '1×1', src: SRC }], drawer_component: { src: SRC } },
    cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src: SRC }] } });
  sonuc[ad] = { durum: r && r.error === 0 ? 'oluşturuldu' : 'hata', id: r && r.data && (r.data.id || r.data.card_id), yanit: JSON.stringify(r).slice(0, 200) };
}
flow.set('kart', sonuc);
return null;` });
  add({ type: 'inject', name: 'bir kez', props: [], repeat: '', crontab: '', once: true, onceDelay: '5', topic: '', x: 150, y: 300, wires: [[fn]] });
  const res = jsonRes(360);
  const fn2 = add({ type: 'function', name: 'kart durumu', outputs: 1, x: 400, y: 360, wires: [[res]], func: "msg.headers={'content-type':'application/json'}; msg.payload = flow.get('kart') || null; return msg;" });
  add({ type: 'http in', name: 'GET /anons/api/kart', url: '/anons/api/kart', method: 'get', upload: false, swaggerDoc: '', x: 160, y: 360, wires: [[fn2]] });
}

const flow = { id: TAB, label: 'Google Anons', info: 'Nest hoparlörlere Türkçe sesli mesaj (yerel Cast). Kaynak: google-anons\\\\', nodes };
if (TAB === 'ga00000000000000') { delete flow.id; flow.nodes.forEach((x) => { delete x.z; }); }
writeFileSync(new URL('flow.json', here), JSON.stringify(flow, null, 1));
console.log('flow.json yazıldı:', nodes.length, 'düğüm, sekme', TAB);
