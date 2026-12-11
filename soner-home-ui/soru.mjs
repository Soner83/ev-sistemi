// SONER SMART HOME arayüzü kopyası (soner-ai/soru.mjs'den; yerel oda.mjs kullanır). Kural tabanlı Türkçe soru-cevap. AI'sız çalışır, hiçbir cihaza komut göndermez.
import { odaAdi, katAdi, bulunma } from './oda.mjs';
const TR = 'tr-TR';
const SIMGE_AD = { isik: 'ışık', anahtar: 'anahtar', priz: 'priz', perde: 'perde', kamera: 'kamera', kontak: 'kapı/pencere sensörü', hareket: 'hareket sensörü', iklim: 'sıcaklık sensörü', sensor: 'sensör', kumanda: 'kumanda' };
const norm = s => String(s || '').toLocaleLowerCase(TR).replace(/[?!.,]/g, ' ').replace(/\s+/g, ' ').trim();
const ODALAR = [['oturma', 'Oturma Odası'], ['salon', 'Oturma Odası'], ['yemek', 'Yemek Odası'], ['mutfa', 'Mutfak'], ['yata', 'Yatak Odası'], ['çocu', 'Çocuk Odası'], ['banyo', 'Banyo'], ['koridor', 'Alt Kat Koridor'], ['hol', 'Üst Kat Hol']];
const odaBul = q => (ODALAR.find(([k]) => q.includes(k)) || [])[1] || null;
const liste = a => a.map(c => `${c.ad} (${odaAdi(c)})`).join(', ');
const ORNEK = 'Örnekler: "Evde kaç cihaz var?", "Hangi ışıklar açık?", "Oturma odasının sıcaklığı kaç derece?", "Hangi cihazlar çevrimdışı?", "Üst katta hangi cihazlar açık veya aktif?"';
const derece = n => n.toLocaleString(TR, { maximumFractionDigits: 1 });

// Cihazın GERÇEK durum verisine göre: 'aktif' | 'pasif' | 'perde' | 'bilinmiyor' | 'cevrimdisi'.
// Çevrimiçi olmak tek başına "çalışıyor" sayılmaz; kamera, kamera prizi, süpürge, kumanda durumu doğrulanamadığı için 'bilinmiyor'.
export function durum(c) {
  const ad = String(c.ad || '').toLocaleUpperCase(TR);
  if (ad.includes('ISITMA MODU')) return 'manuel'; // Cosa manuel mod anahtarı: açık olması ısıtmanın çalıştığı anlamına gelmez
  if (!c.cevrimici) return 'cevrimdisi';
  if (c.tur === 'kamera' || c.tur === 'kumanda' || ad.includes('KAMERA') || ad.includes('SÜPÜRGE')) return 'bilinmiyor';
  if (c.tur === 'perde') return c.seviye == null ? 'bilinmiyor' : 'perde';
  if (c.tur === 'iklim') return 'pasif';
  if (c.tur === 'sensor' && (c.detay == null || c.detay === '—')) return 'bilinmiyor';
  return c.acik ? 'aktif' : 'pasif';
}
// Cosa manuel mod bilgisi: yalnız anahtarın gerçek durumu okunabiliyorsa açık/kapalı yazılır, aksi hâlde "bilinmiyor". Isıtma çalışıyor yorumu yapılmaz.
export function manuelModMetni(c) {
  const okunur = c.cevrimici && c.yetenekler && (c.yetenekler.includes('power') || c.yetenekler.includes('toggle'));
  return `Cosa manuel mod ${!okunur ? 'durumu bilinmiyor' : c.acik ? 'açık' : 'kapalı'}`;
}
const etiket = c => c.tur === 'kontak' ? `${c.ad} (açık)` : c.tur === 'hareket' ? `${c.ad} (hareket var)` : c.ad;

export function cevapla(soru, cihazlar, termostat = null) {
  const q = norm(soru), r = (niyet, cevap, bulundu = true) => ({ niyet, cevap, bulundu });
  const KOMUT = ['aç', 'açın', 'kapat', 'kapatın', 'kapa', 'yak', 'söndür', 'çalıştır', 'durdur', 'ayarla', 'kıs', 'arttır', 'artır'];
  if (q.split(' ').some(w => KOMUT.includes(w)) && !/hangi|kaç|nedir|var mı|mı$/.test(q)) return r('komut_reddedildi', 'Bu sürüm yalnızca okur, cihaz kontrol etmem.');
  const oda = odaBul(q);
  if (/çevrimdışı|çevrim dışı|offline|bağlantısı yok|ulaşılamıyor/.test(q)) {
    const k = cihazlar.filter(c => !c.cevrimici);
    return r('cevrimdisi', k.length ? `${k.length} cihaz çevrimdışı: ${liste(k)}.` : 'Çevrimdışı cihaz yok.');
  }
  if (/sıcaklık|derece|kaç °|nem/.test(q)) {
    const ik = cihazlar.filter(c => c.tur === 'iklim' && c.cevrimici && c.seviye != null && (!oda || odaAdi(c) === oda));
    if (!ik.length) {
      const ek = oda === 'Oturma Odası' && termostat && termostat.ok ? ' Kombi bilgisi var ama oda sıcaklığı değil.' : '';
      return r('sicaklik', `${oda ? bulunma(oda) : 'Evde'} sıcaklık sensörü bulamadım.${ek}`, false);
    }
    return r('sicaklik', ik.map(c => `${bulunma(odaAdi(c))} sıcaklık ${derece(c.seviye)}°${c.detay && c.detay.includes('%') ? ' (nem ' + c.detay.split('·').pop().trim() + ')' : ''}`).join('; ') + '.');
  }
  if (/ışık|lamba|aydınlatma/.test(q) && /açık|yanıyor|yanan/.test(q)) {
    const k = cihazlar.filter(c => c.tur === 'isik' && c.cevrimici && c.acik && (!oda || odaAdi(c) === oda));
    return r('acik_isiklar', k.length ? `${k.length} ışık açık: ${liste(k)}.` : 'Şu an açık ışık yok.');
  }
  const kat = /üst kat/.test(q) ? 'Üst Kat' : /alt kat/.test(q) ? 'Alt Kat' : null;
  if (kat && /cihaz|çalışıyor|açık|aktif/.test(q)) {
    const hepsi = cihazlar.filter(c => katAdi(odaAdi(c)) === kat);
    const gr = { aktif: [], perde: [], bilinmiyor: [], cevrimdisi: [], manuel: [] };
    for (const c of hepsi) { const d = durum(c); if (gr[d]) gr[d].push(c); }
    const p = [];
    p.push(gr.aktif.length ? `${gr.aktif.length} cihaz açık/aktif: ${gr.aktif.map(etiket).join(', ')}` : 'açık/aktif cihaz yok');
    if (gr.manuel.length) p.push(`MANUEL MOD: ${gr.manuel.map(manuelModMetni).join(', ')} (aktif cihaz sayısına dahil değil)`);
    if (gr.perde.length) p.push(`Perdeler: ${gr.perde.map(c => `${c.ad} %${c.seviye} kapalı`).join(', ')}`);
    if (gr.bilinmiyor.length) p.push(`Durumu doğrulanamayan (çevrimiçi ama açık/kapalı verisi yok): ${gr.bilinmiyor.map(c => c.ad).join(', ')}`);
    if (gr.cevrimdisi.length) p.push(`Çevrimdışı: ${gr.cevrimdisi.map(c => c.ad).join(', ')}`);
    const bel = cihazlar.filter(c => odaAdi(c) === 'Belirsiz').length;
    return r('kat', `${bulunma(kat)}: ${p.join('. ')}.${bel ? ` (${bel} cihazın odası belirsiz, bu sonuca dahil değil.)` : ''}`);
  }
  if (oda && /ne var|hangi|cihaz/.test(q)) {
    const k = cihazlar.filter(c => odaAdi(c) === oda);
    return r('oda_listesi', k.length ? `${bulunma(oda)} ${k.length} cihaz: ${k.map(c => c.ad).join(', ')}.` : `${bulunma(oda)} cihaz bulamadım.`);
  }
  if (/kaç cihaz|cihaz sayısı|kaç tane cihaz|toplam cihaz/.test(q)) {
    const d = {}; for (const c of cihazlar) d[SIMGE_AD[c.tur] || c.tur] = (d[SIMGE_AD[c.tur] || c.tur] || 0) + 1;
    return r('sayi', `Evde ${cihazlar.length} cihaz var: ${Object.entries(d).map(([a, n]) => `${n} ${a}`).join(', ')}.`);
  }
  return r('bilinmiyor', `Bunu anlayamadım. ${ORNEK}`, false);

}
