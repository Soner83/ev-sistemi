import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const VARSAYILAN = {
  sesli: true, telefon: true, anonsHedef: 'ust',
  turler: { hatirlatma: true, basladi: true, golFb: true, golRakip: true, sari: true, kirmizi: true, devre: true, ikinciYari: true, bitti: true, puan: true, ertelendi: true },
  sessizSaat: { bas: '23:30', bit: '08:00' },
};

function tamamla(ayar = {}) {
  const anonsHedef = ['ust', 'alt', 'hepsi'].includes(ayar.anonsHedef) ? ayar.anonsHedef : VARSAYILAN.anonsHedef;
  return { ...VARSAYILAN, ...ayar,
    anonsHedef,
    turler: { ...VARSAYILAN.turler, ...(ayar.turler || {}) },
    sessizSaat: { ...VARSAYILAN.sessizSaat, ...(ayar.sessizSaat || {}) } };
}
export function ayarYukle(dosya) {
  try { return tamamla(JSON.parse(readFileSync(dosya, 'utf8'))); } catch { return tamamla(); }
}
export function ayarKaydet(dosya, ayar) {
  mkdirSync(dirname(dosya), { recursive: true });
  writeFileSync(dosya, JSON.stringify(tamamla(ayar), null, 2), 'utf8');
}
const tipAnahtari = {
  HATIRLATMA: 'hatirlatma', MAC_BASLADI: 'basladi', GOL_FB: 'golFb', GOL_RAKIP: 'golRakip',
  GOL_IPTAL: 'golFb', SARI: 'sari', KIRMIZI: 'kirmizi', DEVRE_ARASI: 'devre',
  IKINCI_YARI: 'ikinciYari', MAC_BITTI: 'bitti', SONUC_PUAN: 'puan', ERTELENDI: 'ertelendi', IPTAL: 'ertelendi',
};
function dakika(d) { const [h, m] = String(d || '00:00').split(':').map(Number); return h * 60 + m; }
export function izinli(ayar, olayTipi, simdi = new Date()) {
  const a = tamamla(ayar), k = tipAnahtari[olayTipi];
  if (!k || !a.turler[k]) return { anons: false, telefon: false };
  const now = simdi.getHours() * 60 + simdi.getMinutes(), bas = dakika(a.sessizSaat.bas), bit = dakika(a.sessizSaat.bit);
  const sessiz = bas <= bit ? now >= bas && now < bit : now >= bas || now < bit;
  return { anons: !!a.sesli && !sessiz, telefon: !!a.telefon };
}
