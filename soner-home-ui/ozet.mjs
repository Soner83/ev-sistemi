// Arayüz için salt okunur özet. soner-ai çekirdeğini (oda, durum, soru) olduğu gibi kullanır; o dosyalar değiştirilmez.
import { odaAdi, katAdi } from './oda.mjs';
import { durum, manuelModMetni } from './soru.mjs';

export const KATLAR = {
  'Üst Kat': ['Oturma Odası', 'Yemek Odası', 'Mutfak', 'Üst Kat Hol'],
  'Alt Kat': ['Yatak Odası', 'Çocuk Odası', 'Alt Kat Koridor', 'Banyo'],
};
const TR = 'tr-TR';
const DURUM_YAZI = { aktif: 'Açık / aktif', pasif: 'Kapalı', perde: 'Perde', bilinmiyor: 'Durumu doğrulanamadı', cevrimdisi: 'Çevrimdışı', manuel: 'Manuel mod' };

function nem(c) { const m = String(c.detay || '').match(/%\s*(\d+)/); return m ? Number(m[1]) : null; }

function cihazKaydi(c) {
  const d = durum(c);
  let detay = c.detay || '';
  if (d === 'manuel') detay = manuelModMetni(c);
  else if (d === 'perde') detay = `%${c.seviye} kapalı`;
  else if (c.tur === 'kontak') detay = c.acik ? 'Açık' : 'Kapalı';
  else if (c.tur === 'hareket') detay = c.acik ? 'Hareket var' : 'Hareket yok';
  return { id: c.id, ad: c.ad, tur: c.tur, durum: d, durumYazi: DURUM_YAZI[d], detay, cevrimici: c.cevrimici, acik: !!c.acik };
}

export function ozetle(cihazlar, { bayat = false, sonOkuma = null, hata = null } = {}) {
  const odaMap = new Map();
  const ekle = (ad, kat) => { if (!odaMap.has(ad)) odaMap.set(ad, { ad, kat, cihazlar: [], sicaklik: null, nem: null }); return odaMap.get(ad); };
  for (const [kat, odalar] of Object.entries(KATLAR)) for (const o of odalar) ekle(o, kat);
  for (const c of cihazlar) {
    const o = ekle(odaAdi(c), katAdi(odaAdi(c)));
    o.cihazlar.push(cihazKaydi(c));
    if (c.tur === 'iklim' && c.cevrimici && c.seviye != null) { (o._s = o._s || []).push(c.seviye); const n = nem(c); if (n != null) (o._n = o._n || []).push(n); }
  }
  const ort = d => (d && d.length ? Math.round(d.reduce((x, y) => x + y, 0) / d.length * 10) / 10 : null);
  const odalar = [...odaMap.values()].map(({ _s, _n, ...o }) => ({
    ...o, sicaklik: ort(_s), nem: _n ? Math.round(ort(_n)) : null,
    cihazSayisi: o.cihazlar.length,
    aktifSayisi: o.cihazlar.filter(x => x.durum === 'aktif').length,
    cevrimdisiSayisi: o.cihazlar.filter(x => x.durum === 'cevrimdisi').length,
  })).filter(o => o.kat || o.cihazSayisi); // katı olmayan oda yalnız cihaz varsa (Belirsiz) gösterilir
  const acikIsiklar = cihazlar.filter(c => c.tur === 'isik' && c.cevrimici && c.acik).map(c => ({ ad: c.ad, oda: odaAdi(c) }));
  const cevrimdisi = cihazlar.filter(c => !c.cevrimici).map(c => ({ ad: c.ad, oda: odaAdi(c) }));
  const sicakliklar = odalar.filter(o => o.sicaklik != null);
  return {
    toplamCihaz: cihazlar.length,
    aktifCihaz: odalar.reduce((a, o) => a + o.aktifSayisi, 0),
    acikIsiklar, cevrimdisi,
    ortalamaSicaklik: sicakliklar.length ? Math.round(sicakliklar.reduce((a, o) => a + o.sicaklik, 0) / sicakliklar.length * 10) / 10 : null,
    katlar: Object.keys(KATLAR),
    odalar,
    belirsizSayisi: odalar.filter(o => o.ad === 'Belirsiz').reduce((a, o) => a + o.cihazSayisi, 0),
    bayat, sonOkuma, hata,
    genel: cevrimdisi.length ? 'uyari' : 'iyi',
  };
}
export const kisaTr = s => String(s).toLocaleUpperCase(TR);
