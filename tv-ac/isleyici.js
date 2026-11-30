// Node-RED "Google TV kumanda" düğümünün istek kodu (build-flow.mjs içine gömülür).
// GET  /tvac/api/durum[?tv=oturma|yemek|yatak]  → seçili TV durumu + tvler listesi
// POST /tvac/api/ac {tv, islem, tus, kod}       → aç/kapat/degistir, ses+/ses-/sessiz, tus, esles (kod yoksa başlatır, varsa tamamlar)
const TV = flow.get('TVler') || {};
const q = (msg.req && msg.req.query) || {};
const b = (msg.req.method === 'POST' && msg.payload && typeof msg.payload === 'object') ? msg.payload : {};
const tvId = TV[b.tv] ? b.tv : TV[q.tv] ? q.tv : 'oturma';
const M = TV[tvId];
const liste = () => Object.values(TV).map((x) => ({ id: x.id, ad: x.ad, eslesmis: x.eslesmis, bagli: x.bagli, acik: x.acik }));
const ozet = () => ({ tv: tvId, ad: M ? M.ad : null, eslesmis: !!(M && M.eslesmis), bagli: !!(M && M.bagli), acik: M ? M.acik : null, ip: M ? M.ip : null, ses: M ? M.ses || null : null, eslesmeBekliyor: !!(M && M.es && M.es.kodda), tvler: liste() });
if (!M) { msg.payload = { ok: false, hata: 'hazır değil' }; return msg; }
if (msg.req.method === 'GET') { msg.payload = ozet(); return msg; }
// Eşleşme: kod yoksa TV'de kodu göster, kod varsa tamamla
if (b.islem === 'esles') {
  try {
    if (!b.kod) { await M.esBasla(); msg.payload = Object.assign({ ok: true, islem: 'esles', kodBekleniyor: true }, ozet()); }
    else { await M.esKod(b.kod); await new Promise((r) => setTimeout(r, 2500)); msg.payload = Object.assign({ ok: true, islem: 'esles', tamam: true }, ozet()); }
  } catch (e) { msg.payload = Object.assign({ ok: false, islem: 'esles', hata: String(e.message || e).slice(0, 90) }, ozet()); }
  return msg;
}
if (!M.eslesmis) { msg.payload = Object.assign({ ok: false, hata: 'Bu TV henüz eşleşmedi' }, ozet()); return msg; }
// Ses tuşları: yalnız TV açık ve bağlıyken (24 ses+, 25 ses−, 164 sessiz)
const SES = { 'ses+': 24, 'ses-': 25, sessiz: 164 };
if (SES[b.islem]) {
  msg.payload = M.bagli && M.acik ? Object.assign({ ok: true, islem: b.islem }, ozet()) : Object.assign({ ok: false, islem: b.islem, hata: M.bagli ? 'TV kapalı' : 'TV bağlantısı yok' }, ozet());
  if (msg.payload.ok) { M.tus(SES[b.islem]); await new Promise((ok) => setTimeout(ok, 350)); msg.payload.ses = M.ses || null; }
  return msg;
}
// Kumanda tuşları (Android tuş kodları): yön, Tamam, Geri, Ana ekran, Menü, oynat/duraklat — yalnız TV açık ve bağlıyken
const TUS = { yukari: 19, asagi: 20, sol: 21, sag: 22, tamam: 23, geri: 4, ana: 3, menu: 82, oynat: 85 };
if (b.islem === 'tus') {
  const k = TUS[b.tus];
  if (!k) { msg.statusCode = 400; msg.payload = Object.assign({ ok: false, hata: 'bilinmeyen tuş' }, ozet()); return msg; }
  msg.payload = M.bagli && M.acik ? Object.assign({ ok: true, islem: 'tus', tus: b.tus }, ozet()) : Object.assign({ ok: false, islem: 'tus', hata: M.bagli ? 'TV kapalı' : 'TV bağlantısı yok' }, ozet());
  if (msg.payload.ok) M.tus(k);
  return msg;
}
let islem = ['ac', 'kapat', 'degistir'].includes(b.islem) ? b.islem : 'ac';
const bas = Date.now(); let sonuc;
try {
  if (!M.bagli) {
    // TV derin uykuda olabilir (Wi-Fi kapalı): uyandırmayı dene, en çok ~7 sn bekle
    await M.wol();
    for (let k = 0; k < 7 && !M.bagli; k++) { if (!M.sock) M.baglan(); await new Promise((r) => setTimeout(r, 1000)); if (k === 3) await M.wol(); }
  }
  if (!M.bagli) { M.ipBul().then(() => M.baglan()); throw new Error(M.mac ? 'TV derin uykuda, kumandayla açın' : 'TV ağda yok (kapalı), kumandayla açın'); }
  if (islem === 'degistir') islem = M.acik ? 'kapat' : 'ac';
  if ((islem === 'ac') !== !!M.acik) {
    // Güç tuşu (26); ikinci kez basmak kapatabileceği için tekrar basılmaz
    M.tus(26); await M.durumBekle(3000);
    // Tutmadıysa yedek: "uyan" (224) — kapatma riski yok
    if (islem === 'ac' && !M.acik) { M.tus(224); await M.durumBekle(5000); }
  }
  sonuc = Object.assign({ ok: (islem === 'ac') === !!M.acik, islem, sure: Date.now() - bas }, ozet());
  if (!sonuc.ok) sonuc.hata = 'TV ' + (islem === 'ac' ? 'açılmadı' : 'kapanmadı');
} catch (e) { sonuc = Object.assign({ ok: false, islem, hata: String(e.message || e).slice(0, 80) }, ozet()); }
const g = flow.get('gunluk') || []; g.unshift(Object.assign({ zaman: new Date().toISOString(), kim: msg.req.ip, tv: tvId }, sonuc, { tvler: undefined })); flow.set('gunluk', g.slice(0, 15));
msg.payload = sonuc; return msg;
