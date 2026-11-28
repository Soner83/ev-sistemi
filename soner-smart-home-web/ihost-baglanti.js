// SONER SMART HOME — iHost bağlantı modülü (tarayıcı, ES modülü).
// iHost'a doğrudan değil, mevcut Ev Paneli vekili üzerinden konuşur:
//   GET  /panel/api/devices          → cihaz listesi (token Node-RED'de kalır)
//   PUT  /panel/api/devices/:seri    → {state:{...}} (Node-RED izin listesi: power, toggle, brightness, percentage, motor-control, ...)
//   GET  /panel/api/termostat        → Kombi durumu
//   POST /panel/api/termostat/hedef  → {hedef: 22.1}
// Bağlantı koparsa son bilinen durum "eski" (bayat) olarak tutulur; uygulama çalışmaya devam eder.

const TR = 'tr-TR';

/** Emojileri ve fazla boşlukları temizler: "💡  OTURMA O. " → "OTURMA O." */
export function temizAd(ham) {
  return String(ham || '')
    .replace(/[‍︀-️]/gu, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function ipucuTur(ham) {
  if (/💡|🌈/u.test(ham)) return 'isik';
  if (/🔌|🔋/u.test(ham)) return 'priz';
  return null;
}

/** Hiç kontrol edilmeyen cihaz (Cosa Isıtma Modu: aç/kapa Cosa'yı manuel moda alır). */
export function korunan(ad) { return ad.toLocaleLowerCase(TR).includes('ısıtma modu'); }
/** Onay isteyen cihaz: alarm ve kamera elektriği. */
export function kritik(ad) { const k = ad.toLocaleLowerCase(TR); return k.includes('alarm') || k.includes('kamera'); }

const KONTROLLU = new Set(['isik', 'anahtar', 'priz', 'perde']);
const g = (st, a, b) => (st && st[a] ? st[a][b] : undefined);

/**
 * iHost kaydını uygulama cihaz(lar)ına çevirir. Saf fonksiyon.
 * Cihaz: {id, seri, kanal, ad, hamAd, tur, kategori, cevrimici, acik, seviye, detay, saltOkunur, onayIster, yetenekler}
 * tur: isik | anahtar | priz | perde | kamera | kontak | hareket | iklim | sensor | kumanda
 */
export function cevir(liste) {
  const cihazlar = [];
  for (const d of liste || []) {
    if (!d || d.display_category === 'bridge') continue;
    const ad = temizAd(d.name);
    const st = d.state || {};
    const yet = new Set((d.capabilities || []).map(c => c.capability));
    const cevrimici = d.online !== false;
    const ekle = (tur, o = {}) => {
      const sonAd = o.ad || ad;
      const salt = !KONTROLLU.has(tur) || korunan(sonAd);
      cihazlar.push({
        id: o.kanal ? `${d.serial_number}.k${o.kanal}` : d.serial_number,
        seri: d.serial_number, kanal: o.kanal || null, ad: sonAd, hamAd: o.hamAd || d.name,
        tur, kategori: d.display_category, cevrimici,
        acik: !!o.acik, seviye: o.seviye ?? null, detay: o.detay ?? null,
        saltOkunur: salt, onayIster: !salt && kritik(sonAd), yetenekler: [...yet],
      });
    };

    switch (d.display_category) {
      case 'camera': ekle('kamera', { detay: cevrimici ? 'Çevrimiçi' : 'Çevrimdışı' }); break;
      case 'curtain': {
        const p = g(st, 'percentage', 'percentage');
        ekle('perde', { acik: (p ?? 0) > 0, seviye: p ?? null, detay: p == null ? '—' : `%${p}` });
        break;
      }
      case 'contactSensor': {
        const acik = g(st, 'contact', 'contact'); // bu evde true = AÇIK
        const pil = g(st, 'battery', 'battery');
        let detay = acik == null ? '—' : (acik ? 'Açık' : 'Kapalı');
        if (pil != null && pil <= 20) detay += ` · Pil %${Math.round(pil)}`;
        ekle('kontak', { acik: acik === true, detay });
        break;
      }
      case 'motionSensor': {
        const h = g(st, 'motion', 'motion');
        ekle('hareket', { acik: h === true, detay: h == null ? '—' : (h ? 'Hareket var' : 'Hareket yok') });
        break;
      }
      case 'temperatureAndHumiditySensor': {
        const t = g(st, 'temperature', 'temperature'), n = g(st, 'humidity', 'humidity');
        const parca = [t != null ? `${t.toLocaleString(TR, { maximumFractionDigits: 1 })}°` : null, n != null ? `%${Math.round(n)}` : null];
        ekle('iklim', { seviye: t ?? null, detay: parca.filter(Boolean).join(' · ') || '—' });
        break;
      }
      case 'sensor': {
        const isik = g(st, 'illumination', 'illumination');
        if (isik != null) { ekle('sensor', { detay: `Işık seviyesi ${Math.round(isik)}` }); break; }
        const v = g(st, 'detect', 'detected');
        ekle('sensor', { acik: v === true, detay: v == null ? '—' : (v ? 'Evet' : 'Hayır') });
        break;
      }
      case 'button': {
        const p = g(st, 'press', 'press');
        const adlar = { singlePress: 'tek basış', doublePress: 'çift basış', longPress: 'uzun basış' };
        ekle('kumanda', { detay: p ? `Son: ${adlar[p] || p}` : 'Kumanda' });
        break;
      }
      case 'light': {
        const b = g(st, 'brightness', 'brightness');
        ekle('isik', { acik: g(st, 'power', 'powerState') === 'on', seviye: b ?? null, detay: b != null ? `%${b}` : null });
        break;
      }
      default: { // switch, plug ve diğerleri
        const kanallar = st.toggle && typeof st.toggle === 'object' ? st.toggle : {};
        const anahtarlar = Object.keys(kanallar).sort();
        if (yet.has('toggle') && anahtarlar.length) {
          for (const k of anahtarlar) {
            const hamKanal = (d.toggle_names && d.toggle_names[k]) || '';
            const kanalAd = temizAd(hamKanal) || `${ad} ${k}`;
            ekle(ipucuTur(hamKanal) || ipucuTur(d.name) || 'anahtar',
              { kanal: k, ad: kanalAd, hamAd: hamKanal || d.name, acik: kanallar[k] && kanallar[k].toggleState === 'on' });
          }
        } else if (yet.has('power')) {
          ekle(ipucuTur(d.name) || (d.display_category === 'plug' ? 'priz' : 'anahtar'),
            { acik: g(st, 'power', 'powerState') === 'on' });
        } else {
          ekle('sensor', { detay: '—' });
        }
      }
    }
  }
  return cihazlar;
}

/** Komutu Ev Paneli PUT gövdesindeki "state" nesnesine çevirir. Saf fonksiyon; uygun değilse hata atar. */
export function komutGovdesi(cihaz, komut) {
  if (!cihaz) throw new Error('Cihaz bulunamadı');
  if (cihaz.saltOkunur) throw new Error('Bu cihaz salt okunur');
  const yet = new Set(cihaz.yetenekler);
  switch (komut.tip) {
    case 'guc': {
      const v = komut.acik ? 'on' : 'off';
      if (cihaz.kanal) return { toggle: { [cihaz.kanal]: { toggleState: v } } };
      if (cihaz.tur === 'perde' && yet.has('motor-control')) return { 'motor-control': { motorControl: komut.acik ? 'open' : 'close' } };
      if (!yet.has('power')) throw new Error('Desteklenmiyor');
      return { power: { powerState: v } };
    }
    case 'seviye': {
      const p = Math.round(Math.min(Math.max(Number(komut.deger), 0), 100));
      if (cihaz.tur === 'perde' && yet.has('percentage')) return { percentage: { percentage: p } };
      if (!yet.has('brightness')) throw new Error('Desteklenmiyor');
      const s = { brightness: { brightness: Math.max(p, 1) } };
      if (!cihaz.acik && yet.has('power')) s.power = { powerState: 'on' };
      return s;
    }
    case 'dur':
      if (!yet.has('motor-control')) throw new Error('Desteklenmiyor');
      return { 'motor-control': { motorControl: 'stop' } };
    default: throw new Error('Bilinmeyen komut');
  }
}

/**
 * Bağlantı nesnesi. Kullanım:
 *   const b = new IHostBaglanti();  b.abone(durum => ...);  b.baslat();
 * durum = {cihazlar, termostat, baglanti: 'bagli'|'bekliyor'|'kopuk', hata, sonGuncelleme, eski}
 */
export class IHostBaglanti {
  constructor({ taban = '', aralik = 3000, termostatAralik = 5000, zamanAsimi = 8000 } = {}) {
    this.taban = taban; this.aralik = aralik; this.termostatAralik = termostatAralik; this.zamanAsimi = zamanAsimi;
    this.durum = { cihazlar: [], termostat: null, baglanti: 'bekliyor', hata: null, sonGuncelleme: null, eski: false };
    this._aboneler = new Set();
    this._iyimser = new Map(); // id → {acik, seviye, bitis}  (dokununca hemen göster, birkaç sn tut)
    this._hataSay = 0; this._zaman = null; this._tZaman = null; this._calisiyor = false;
  }

  abone(fn) { this._aboneler.add(fn); fn(this.durum); return () => this._aboneler.delete(fn); }
  _yay() { for (const fn of this._aboneler) { try { fn(this.durum); } catch (e) { console.error(e); } } }

  async _istek(yol, secenek = {}) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), this.zamanAsimi);
    try {
      const r = await fetch(this.taban + yol, { cache: 'no-store', ...secenek, signal: ctl.signal });
      const govde = await r.json().catch(() => null);
      if (!r.ok) throw new Error((govde && (govde.message || govde.error)) || `HTTP ${r.status}`);
      return govde;
    } catch (e) {
      throw new Error(e.name === 'AbortError' ? 'Zaman aşımı' : (e.message || 'Bağlantı hatası'));
    } finally { clearTimeout(t); }
  }

  baslat() {
    if (this._calisiyor) return;
    this._calisiyor = true;
    this._dongu(); this._termostatDongu();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.yenile(); });
  }
  durdur() { this._calisiyor = false; clearTimeout(this._zaman); clearTimeout(this._tZaman); }

  async _dongu() {
    clearTimeout(this._zaman);
    await this.yenile();
    if (!this._calisiyor) return;
    // Hata sürerse bekleme uzar (en çok 30 sn); sekme gizliyken 15 sn.
    const bekle = document.hidden ? 15000 : Math.min(this.aralik * Math.pow(2, this._hataSay), 30000);
    this._zaman = setTimeout(() => this._dongu(), bekle);
  }

  async _termostatDongu() {
    clearTimeout(this._tZaman);
    await this.termostatOku();
    if (!this._calisiyor) return;
    this._tZaman = setTimeout(() => this._termostatDongu(), document.hidden ? 30000 : this.termostatAralik);
  }

  async yenile() {
    try {
      const g = await this._istek('/panel/api/devices');
      if (!g || g.error !== 0 || !g.data || !Array.isArray(g.data.device_list)) {
        throw new Error(g && g.error === 401 ? 'iHost izni yok' : ((g && g.message) || 'Beklenmeyen yanıt'));
      }
      const simdi = Date.now();
      const liste = cevir(g.data.device_list).map(c => {
        const i = this._iyimser.get(c.id);
        if (!i) return c;
        if (i.bitis < simdi || (i.acik === c.acik && (i.seviye == null || i.seviye === c.seviye))) { this._iyimser.delete(c.id); return c; }
        return { ...c, acik: i.acik, seviye: i.seviye ?? c.seviye };
      });
      this._hataSay = 0;
      Object.assign(this.durum, { cihazlar: liste, baglanti: 'bagli', hata: null, sonGuncelleme: simdi, eski: false });
    } catch (e) {
      this._hataSay = Math.min(this._hataSay + 1, 4);
      Object.assign(this.durum, { baglanti: 'kopuk', hata: e.message, eski: this.durum.cihazlar.length > 0 });
    }
    this._yay();
  }

  async termostatOku() {
    try {
      const t = await this._istek('/panel/api/termostat');
      this.durum.termostat = t && t.ok ? t : null;
    } catch { /* termostat yoksa sessiz geç; cihazlar etkilenmez */ }
    this._yay();
  }

  bul(id) { return this.durum.cihazlar.find(c => c.id === id) || null; }

  /** komut: {tip:'guc', acik} | {tip:'seviye', deger:0-100} | {tip:'dur'} */
  async komut(id, komut) {
    const c = this.bul(id);
    const state = komutGovdesi(c, komut);
    // İyimser güncelleme: ekran hemen değişir, 8 sn içinde gerçek durumla eşleşmezse geri döner.
    const yeni = { ...c };
    if (komut.tip === 'guc') yeni.acik = !!komut.acik;
    if (komut.tip === 'seviye') { yeni.seviye = Number(komut.deger); if (c.tur === 'isik') yeni.acik = true; }
    if (komut.tip !== 'dur') {
      this._iyimser.set(id, { acik: yeni.acik, seviye: komut.tip === 'seviye' ? yeni.seviye : null, bitis: Date.now() + 8000 });
      this.durum.cihazlar = this.durum.cihazlar.map(x => (x.id === id ? yeni : x));
      this._yay();
    }
    try {
      const r = await this._istek('/panel/api/devices/' + encodeURIComponent(c.seri), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state }),
      });
      if (r && r.error !== 0) throw new Error(r.message || `iHost hata ${r.error}`);
    } catch (e) {
      this._iyimser.delete(id);
      await this.yenile();
      throw e;
    }
    setTimeout(() => this.yenile(), 1500);
  }

  /** Kombi hedef derecesi (5–32°, 0,1 adım). Donma korumada / kontrol kapalıyken gönderilmez. */
  async termostatHedef(derece) {
    const t = this.durum.termostat;
    if (!t || t.kontrol === false) throw new Error('Kombi kontrolü kapalı');
    if (t.secenek === 'frozen') throw new Error('Kombi donma korumasında');
    const h = Math.round(Math.min(Math.max(Number(derece), 5), 32) * 10) / 10;
    const r = await this._istek('/panel/api/termostat/hedef', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hedef: h }),
    });
    if (r && r.ok === false) throw new Error(r.error || 'Kaydedilemedi');
    await this.termostatOku();
  }
}
