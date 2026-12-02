// SONER SMART HOME – NSPanel mantığı (Node-RED işlev düğümüne olduğu gibi gömülür, Node'da da test edilir).
// Dış bağımlılık yok. Cihaz listesi = mevcut GET /panel/api/devices cevabı (değiştirilmez, yalnız okunur).
const NSP = (() => {
  // Ekrandaki kutu → iHost cihazı. tur: guc (power) | kanal (toggle k) | perde (motor-control)
  const CIHAZ = {
    hol: { sn: '6d8f39cc-4781-4a65-9e06-6364e66a2428', tur: 'guc' },
    mutfak: { sn: '84b80651-91d5-4ba8-88ef-e13b001b1aa4', tur: 'kanal', k: '1' },
    yemek: { sn: 'd27e2a5a-8adb-49e9-9331-c43b67c025de', tur: 'guc' },
    // 6 LED (kullanıcı seçimi 2026-12-02): 5 ayrı LED cihazı + Mutfak anahtarının 2. kanalı.
    // Oturma Odası anahtarının 1. kanalı ("PERDE LED" adlı kanal) bilerek YOK.
    led0: { sn: '2b24da63-d203-460d-a6ca-b073ebad7d48', tur: 'guc', ad: 'TV LED' },
    led1: { sn: '15eb0f13-44c2-4741-8e6d-2a1b3122942b', tur: 'guc', ad: 'PERDE LED' },
    led2: { sn: '944b8891-8c32-441d-9689-f3a8984f206f', tur: 'guc', ad: 'MUTFAK LED' },
    led3: { sn: '84b80651-91d5-4ba8-88ef-e13b001b1aa4', tur: 'kanal', k: '2', ad: 'MUTFAK LED 2 (Mutfak anahtarı k2)' },
    led4: { sn: 'f74b834b-8d17-4b03-a003-c364b766f98c', tur: 'guc', ad: 'KAPI ÜSTÜ LED' },
    led5: { sn: '0xa4c138086eefffff', tur: 'guc', ad: 'ÇOCUK O. LED' },
    p1: { sn: '0x00124b002b489466', tur: 'perde' },
    p2: { sn: '0x00124b002b7c5175', tur: 'perde' },
  };
  const SICAKLIK_SN = '853304f3-2ee2-4047-881d-40ee10f7168a'; // Cosa "ODA SICAKLIĞI"
  const LEDLER = ['led0', 'led1', 'led2', 'led3', 'led4', 'led5'];
  const HEPSI = ['hol', 'mutfak', 'yemek', ...LEDLER];

  const listeAl = (cevap) => (cevap && cevap.data && Array.isArray(cevap.data.device_list)) ? cevap.data.device_list : (Array.isArray(cevap) ? cevap : []);
  const bul = (liste, sn) => liste.find(d => d.serial_number === sn);

  // 1 açık, 0 kapalı, -1 yok/çevrimdışı
  function acikMi(liste, anahtar) {
    const c = CIHAZ[anahtar]; const d = c && bul(liste, c.sn);
    if (!d || d.online === false) return -1;
    const st = d.state || {};
    if (c.tur === 'kanal') { const t = st.toggle && st.toggle[c.k]; return t ? (t.toggleState === 'on' ? 1 : 0) : -1; }
    return st.power ? (st.power.powerState === 'on' ? 1 : 0) : -1;
  }
  // Perde açıklığı %: iHost percentage = kapalılık (0 tam açık, 100 tam kapalı) → açıklık = 100 - p. -1 = yok.
  function perdeAcik(liste, anahtar) {
    const d = bul(liste, CIHAZ[anahtar].sn);
    if (!d || d.online === false) return -1;
    const p = d.state && d.state.percentage && d.state.percentage.percentage;
    return typeof p === 'number' ? Math.max(0, Math.min(100, 100 - Math.round(p))) : -1;
  }
  const virgul = (v, h) => (typeof v === 'number' && isFinite(v)) ? v.toFixed(h).replace('.', ',') : null;

  function durum(cevap) {
    const liste = listeAl(cevap);
    const s = bul(liste, SICAKLIK_SN);
    const st = (s && s.state) || {};
    const t = st.temperature && st.temperature.temperature, n = st.humidity && st.humidity.humidity;
    return {
      ok: liste.length > 0 ? 1 : 0,
      hol: acikMi(liste, 'hol'), mutfak: acikMi(liste, 'mutfak'), yemek: acikMi(liste, 'yemek'),
      led: LEDLER.map(k => acikMi(liste, k)),
      perde: [perdeAcik(liste, 'p1'), perdeAcik(liste, 'p2')],
      sic: (s && s.online !== false) ? virgul(t, 1) : null,
      nem: (s && s.online !== false && typeof n === 'number') ? Math.round(n) : null,
    };
  }

  // Ekrandan gelen anahtar → iHost komutları [{sn, state}] (aynı cihaza gidenler tek komutta birleşir)
  function plan(anahtar, cevap) {
    const liste = listeAl(cevap);
    const is = [];
    const guc = (k, ac) => {
      const c = CIHAZ[k];
      if (c.tur === 'kanal') is.push({ sn: c.sn, state: { toggle: { [c.k]: { toggleState: ac ? 'on' : 'off' } } } });
      else is.push({ sn: c.sn, state: { power: { powerState: ac ? 'on' : 'off' } } });
    };
    const degistir = (k) => { const a = acikMi(liste, k); if (a === -1) return 'yok:' + k; guc(k, a !== 1); return null; };
    const perde = (k, h) => is.push({ sn: CIHAZ[k].sn, state: { 'motor-control': { motorControl: h } } });
    const HAREKET = { ac: 'open', dur: 'stop', kapat: 'close' };
    let m;
    if (['hol', 'mutfak', 'yemek'].includes(anahtar) || /^led[0-5]$/.test(anahtar)) { const h = degistir(anahtar); if (h) return { hata: h }; }
    else if ((m = /^(p1|p2|p12)_(ac|dur|kapat)$/.exec(anahtar))) { (m[1] === 'p12' ? ['p1', 'p2'] : [m[1]]).forEach(k => perde(k, HAREKET[m[2]])); }
    else if (anahtar === 'ledhepsi_ac' || anahtar === 'ledhepsi_kapat') LEDLER.forEach(k => guc(k, anahtar.endsWith('_ac')));
    else if (anahtar === 'hepsikapat') HEPSI.forEach(k => guc(k, false));
    else return { hata: 'bilinmeyen:' + String(anahtar).slice(0, 30) };
    // birleştir
    const tek = new Map();
    for (const x of is) {
      const v = tek.get(x.sn);
      if (!v) { tek.set(x.sn, { sn: x.sn, state: JSON.parse(JSON.stringify(x.state)) }); continue; }
      if (x.state.toggle) v.state.toggle = Object.assign(v.state.toggle || {}, x.state.toggle);
      else Object.assign(v.state, x.state);
    }
    return { is: [...tek.values()] };
  }

  const izinli = (ip) => /^(::ffff:)?(127\.0\.0\.1|192\.168\.1\.\d{1,3})$/.test(String(ip || '')) || ip === '::1';
  return { CIHAZ, SICAKLIK_SN, LEDLER, durum, plan, izinli };
})();
