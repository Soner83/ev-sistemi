// Node-RED "Google TV kumanda" düğümünün başlangıç kodu (build-flow.mjs içine gömülür; anahtar/sertifika yüklerken doldurulur).
// Her TV için kalıcı Google TV kumanda bağlantısı (TLS 6466). Aynı istemci sertifikası tüm TV'lerde kullanılır;
// her TV ile bir kez eşleşilir (TLS 6467, TV ekranındaki 6 haneli kod). Eşleşen TV'ler /data/tvac/eslesmis.json'da.
const KEY = __KEY__;
const CERT = __CERT__;
const TV_LISTE = [
  { id: 'oturma', ad: 'Oturma Odası TV', desen: /oturma/i, mac: '04:f4:d8:19:45:d3', ip: '192.168.1.110' },
  { id: 'yemek', ad: 'Yemek Odası TV', desen: /yemek/i, mac: null, ip: '192.168.1.142' },
  { id: 'yatak', ad: 'Yatak Odası TV', desen: /yatak/i, mac: null, ip: '192.168.1.143' },
];
const ESDOSYA = '/data/tvac/eslesmis.json';
const eslesmisOku = () => { try { return JSON.parse(fs.readFileSync(ESDOSYA, 'utf8')); } catch (e) { return { oturma: true }; } };
const eslesmisYaz = (o) => { try { fs.mkdirSync('/data/tvac', { recursive: true }); fs.writeFileSync(ESDOSYA, JSON.stringify(o)); } catch (e) {} };

const varint = (n) => { const b = []; while (n > 127) { b.push((n & 127) | 128); n >>>= 7; } b.push(n); return Buffer.from(b); };
const vi = (f, v) => Buffer.concat([varint(f << 3), varint(v)]);
const by = (f, b) => { b = Buffer.isBuffer(b) ? b : Buffer.from(b); return Buffer.concat([varint((f << 3) | 2), varint(b.length), b]); };
function coz(buf) { const o = {}; let i = 0; const rv = () => { let r = 0, s = 0, c; do { c = buf[i++]; r += (c & 127) * 2 ** s; s += 7; } while (c & 128); return r; };
  while (i < buf.length) { const k = rv(), f = k >> 3, t = k & 7; let v; if (t === 0) v = rv(); else if (t === 2) { const l = rv(); v = buf.slice(i, i + l); i += l; } else if (t === 5) { v = buf.readUInt32LE(i); i += 4; } else if (t === 1) { i += 8; v = 0; } else break; (o[f] = o[f] || []).push(v); } return o; }
// Uzunluk önekli mesajları ayır
function parcala(durum, d, fn) {
  durum.rest = Buffer.concat([durum.rest, d]);
  while (durum.rest.length) {
    let i = 0, l = 0, sh = 0, c; do { c = durum.rest[i++]; l += (c & 127) << sh; sh += 7; } while (c & 128 && i < durum.rest.length);
    if (durum.rest.length < i + l) break;
    const m = coz(durum.rest.slice(i, i + l)); durum.rest = durum.rest.slice(i + l); fn(m);
  }
}
function eureka(ip, ms) {
  return new Promise((ok) => {
    const r = http.get({ hostname: ip, port: 8008, path: '/setup/eureka_info?params=name', timeout: ms || 2500 }, (res) => {
      let b = ''; res.setEncoding('utf8'); res.on('data', (c) => b += c); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok(null); } });
    });
    r.on('timeout', () => r.destroy()); r.on('error', () => ok(null));
  });
}
// Ağ taraması: tüm TV'ler için ortak, en çok 5 dk'da bir (kapalı TV'ler yüzünden sürekli tarama ağı ve iHost'u yoruyordu)
const TARA = { son: 0, is: null, bulunan: {} };
function tara() {
  if (TARA.is) return TARA.is;
  if (Date.now() - TARA.son < 300000) return Promise.resolve(TARA.bulunan);
  TARA.son = Date.now();
  TARA.is = (async () => {
    const ipler = []; for (let i = 2; i < 255; i++) ipler.push('192.168.1.' + i);
    const bul = {};
    for (let p = 0; p < ipler.length; p += 40) await Promise.all(ipler.slice(p, p + 40).map(async (x) => { const e = await eureka(x, 1500); if (e && e.name) bul[x] = e.name; }));
    TARA.bulunan = bul; TARA.is = null; return bul;
  })();
  return TARA.is;
}
function wol(mac) {
  return new Promise((ok) => {
    if (!mac) return ok(false);
    const m = Buffer.from(mac.replace(/:/g, ''), 'hex'); const p = Buffer.concat([Buffer.alloc(6, 0xff)].concat(Array(16).fill(m)));
    const s = dgram.createSocket('udp4'); s.on('error', () => { try { s.close(); } catch (e) {} ok(false); });
    s.bind(() => { s.setBroadcast(true); let k = 6; for (let i = 0; i < 3; i++) for (const a of ['192.168.1.255', '255.255.255.255']) s.send(p, 9, a, () => { if (--k === 0) { s.close(); ok(true); } }); });
  });
}
const ES = eslesmisOku();
function yeniTV(cfg) {
  const M = { id: cfg.id, ad: cfg.ad, ip: cfg.ip, mac: cfg.mac, bagli: false, acik: null, sock: null, kapali: false, zamanlayici: null, bekleyen: [], eslesmis: !!ES[cfg.id], es: null };
  const tvMi = (e) => !!(e && cfg.desen.test(e.name || '') && /\btv/i.test(e.name || ''));
  M.yolla = (m) => { if (M.sock) M.sock.write(Buffer.concat([varint(m.length), m])); };
  M.tus = (kod) => { M.yolla(by(10, Buffer.concat([vi(1, kod), vi(2, 3)]))); };
  M.ipBul = async () => {
    if (tvMi(await eureka(M.ip))) return true;
    const b = await tara();
    for (const ip in b) if (tvMi({ name: b[ip] })) { M.ip = ip; return true; }
    return false;
  };
  M.baglan = () => {
    if (M.kapali || M.sock || !M.eslesmis) return;
    clearTimeout(M.zamanlayici);
    const durum = { rest: Buffer.alloc(0) };
    const s = tls.connect({ host: M.ip, port: 6466, key: KEY, cert: CERT, rejectUnauthorized: false, timeout: 15000 });
    M.sock = s;
    s.on('data', (d) => parcala(durum, d, (m) => {
      if (m[1]) M.yolla(by(1, Buffer.concat([vi(1, 622), by(2, Buffer.concat([by(1, 'iHost'), by(2, 'Sonoff'), vi(3, 1), by(4, '1'), by(5, 'atvremote'), by(6, '1.0.0')]))])));
      if (m[2]) { M.yolla(by(2, vi(1, 622))); M.bagli = true; M.bos = 0; }
      if (m[8]) M.yolla(by(9, vi(1, (coz(m[8][0])[1] || [0])[0])));
      if (m[40]) { M.acik = (coz(m[40][0])[1] || [0])[0] === 1; M.bagli = true; M.sonDegisim = Date.now(); const b = M.bekleyen; M.bekleyen = []; b.forEach((f) => f()); }
      // Ses seviyesi (RemoteSetVolumeLevel): 6 = en yüksek, 7 = seviye, 8 = sessiz
      if (m[50]) { const v = coz(m[50][0]); M.ses = { seviye: (v[7] || [0])[0], max: (v[6] || [100])[0], sessiz: !!(v[8] || [0])[0] }; }
      durumYaz();
    }));
    s.on('timeout', () => s.destroy());
    s.on('error', () => {});
    s.on('close', () => {
      if (M.sock === s) M.sock = null; M.bagli = false; durumYaz();
      if (M.kapali) return;
      // TV kapalıyken (Mi Stick/Box Wi-Fi'dan düşer) 10 sn'de bir değil, giderek seyrekleşen aralıkla dene (10 sn → en çok 2 dk)
      M.bos = Math.min((M.bos || 0) + 1, 5);
      M.zamanlayici = setTimeout(async () => { await M.ipBul(); M.baglan(); }, Math.min(10000 * 2 ** (M.bos - 1), 120000));
    });
  };
  M.durumBekle = (ms) => new Promise((ok) => { const t = setTimeout(ok, ms); M.bekleyen.push(() => { clearTimeout(t); ok(); }); });
  M.kapat = () => { M.kapali = true; clearTimeout(M.zamanlayici); if (M.sock) M.sock.destroy(); if (M.es && M.es.sock) M.es.sock.destroy(); };
  M.wol = () => wol(M.mac);
  // ---- Eşleşme (TLS 6467): esBasla() TV'de kodu gösterir, esKod(kod) tamamlar ----
  const dis = (alan) => Buffer.concat([vi(1, 2), vi(2, 200), alan]);
  const enc = by(1, Buffer.concat([vi(1, 3), vi(2, 6)])); // HEX, 6 hane
  M.esBasla = async () => {
    if (M.es && M.es.sock) M.es.sock.destroy();
    if (!(await M.ipBul())) throw new Error('TV ağda bulunamadı (açık mı?)');
    return new Promise((ok, red) => {
      const durum = { rest: Buffer.alloc(0) };
      const es = { sock: null, kodda: false, bitti: null };
      M.es = es;
      const yolla = (m) => es.sock.write(Buffer.concat([varint(m.length), m]));
      const z = setTimeout(() => { red(new Error('TV cevap vermedi')); s.destroy(); }, 15000);
      const s = tls.connect({ host: M.ip, port: 6467, key: KEY, cert: CERT, rejectUnauthorized: false }, () => yolla(dis(by(10, Buffer.concat([by(1, 'atvremote'), by(2, 'iHost')])))));
      es.sock = s;
      s.on('data', (d) => parcala(durum, d, (m) => {
        if (m[2] && m[2][0] !== 200) { clearTimeout(z); const h = new Error('TV eşleşmeyi reddetti (' + m[2][0] + ')'); if (es.bitti) es.bitti(h); else red(h); s.destroy(); return; }
        if (m[11]) yolla(dis(by(20, Buffer.concat([enc, vi(3, 1)]))));
        else if (m[20]) yolla(dis(by(30, Buffer.concat([enc, vi(2, 1)]))));
        else if (m[31]) { clearTimeout(z); es.kodda = true; ok(true); }
        else if (m[41]) { if (es.bitti) es.bitti(null); s.end(); }
      }));
      s.on('error', (e) => { clearTimeout(z); if (!es.kodda) red(new Error('TV eşleşme bağlantısı kurulamadı')); });
      s.on('close', () => { if (M.es === es) M.es = null; });
      setTimeout(() => { if (M.es === es) s.destroy(); }, 600000);
    });
  };
  M.esKod = (kod) => new Promise((ok, red) => {
    const es = M.es;
    if (!es || !es.kodda) return red(new Error('Önce "Eşleştir"e basın'));
    kod = String(kod || '').trim().toUpperCase();
    if (!/^[0-9A-F]{6}$/.test(kod)) return red(new Error('Kod 6 hane olmalı (0-9, A-F)'));
    const pc = crypto.createPublicKey(CERT).export({ format: 'jwk' });
    const sv = es.sock.getPeerCertificate();
    let sm = Buffer.from(sv.modulus, 'hex'); while (sm[0] === 0) sm = sm.slice(1);
    let se = BigInt(sv.exponent).toString(16); if (se.length % 2) se = '0' + se;
    const h = crypto.createHash('sha256').update(Buffer.from(pc.n, 'base64url')).update(Buffer.from(pc.e, 'base64url'))
      .update(sm).update(Buffer.from(se, 'hex')).update(Buffer.from(kod.slice(2), 'hex')).digest();
    if (h[0] !== parseInt(kod.slice(0, 2), 16)) return red(new Error('Kod yanlış, TV ekranındakini tekrar yazın'));
    const z = setTimeout(() => red(new Error('TV onay vermedi')), 10000);
    es.bitti = (hata) => {
      clearTimeout(z);
      if (hata) return red(hata);
      M.eslesmis = true; ES[M.id] = true; eslesmisYaz(ES);
      setTimeout(() => M.baglan(), 1500); ok(true);
    };
    const m = Buffer.concat([vi(1, 2), vi(2, 200), by(40, by(1, h))]);
    es.sock.write(Buffer.concat([varint(m.length), m]));
  });
  return M;
}
const TV = {}; for (const c of TV_LISTE) TV[c.id] = yeniTV(c);
function durumYaz() {
  const t = Object.values(TV).map((M) => M.ad.split(' ')[0] + ':' + (!M.eslesmis ? '—' : M.bagli ? (M.acik ? 'AÇIK' : 'kapalı') : 'yok')).join(' ');
  node.status({ fill: TV.oturma.bagli ? 'green' : 'red', shape: 'dot', text: t });
}
const eski = flow.get('TVler'); if (eski) for (const k in eski) if (eski[k] && eski[k].kapat) eski[k].kapat();
const eskiM = flow.get('M'); if (eskiM && eskiM.kapat) eskiM.kapat();
flow.set('TVler', TV);
flow.set('M', TV.oturma); // eski adresler (/tvac/kart) için
for (const M of Object.values(TV)) if (M.eslesmis) M.ipBul().then(() => M.baglan());
durumYaz();
