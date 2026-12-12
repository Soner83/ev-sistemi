import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const durumCanli = m => m && ['CANLI', 'DEVRE'].includes(m.durum);
const tipOlay = o => ({ GOL: o.takim === 'FB' ? 'GOL_FB' : 'GOL_RAKIP', PENALTI_GOL: o.takim === 'FB' ? 'GOL_FB' : 'GOL_RAKIP', KENDI_KALESINE: o.takim === 'FB' ? 'GOL_RAKIP' : 'GOL_FB', SARI: 'SARI', KIRMIZI: 'KIRMIZI', IKINCI_SARI: 'KIRMIZI' })[o.tur];
const marker = (m, s) => `__${s}|${m?.id || ''}`;

export function farkla(onceki, simdi, gonderilenler = new Set()) {
  const sent = gonderilenler instanceof Set ? new Set(gonderilenler) : new Set(gonderilenler || []);
  const olaylar = [];
  const push = (key, tip, mac, extra = {}) => { if (!sent.has(key)) { sent.add(key); olaylar.push({ anahtar: key, tip, mac: simdi || onceki, ...extra }); } };
  if (!simdi) return { olaylar, gonderilenler: sent };
  const liveKey = marker(simdi, 'CANLI_GORULDU');
  if (!onceki) {
    for (const e of simdi.olaylar || []) if (e.anahtar) sent.add(e.anahtar);
    if (durumCanli(simdi)) sent.add(liveKey);
    return { olaylar, gonderilenler: sent };
  }
  if (durumCanli(onceki)) sent.add(liveKey);
  if (onceki.durum === 'PLANLI' && durumCanli(simdi)) push(marker(simdi, 'BASLADI'), 'MAC_BASLADI', simdi);
  for (const e of simdi.olaylar || []) {
    const tip = tipOlay(e); if (tip) push(e.anahtar || `${simdi.id}|${e.dakika}|${e.tur}|${e.oyuncu}`, tip, simdi, { dakika: e.dakika, oyuncu: e.oyuncu, takim: e.takim });
  }
  const delta = (simdi.skorEv || 0) + (simdi.skorDep || 0) - ((onceki.skorEv || 0) + (onceki.skorDep || 0));
  const prevScore = `${onceki.skorEv || 0}-${onceki.skorDep || 0}`, newScore = `${simdi.skorEv || 0}-${simdi.skorDep || 0}`;
  if (delta < 0) push(marker(simdi, `GOL_IPTAL:${prevScore}:${newScore}`), 'GOL_IPTAL', simdi, { dakika: simdi.dakika });
  else if (delta > 0 && !(simdi.olaylar || []).some(e => e.tur === 'GOL' || e.tur === 'KENDI_KALESINE' || e.tur === 'PENALTI_GOL')) {
    const homeDelta = (simdi.skorEv || 0) - (onceki.skorEv || 0), fbScored = (simdi.fbEvMi ? homeDelta : delta - homeDelta) > 0;
    push(marker(simdi, `SKOR:${prevScore}:${newScore}`), fbScored ? 'GOL_FB' : 'GOL_RAKIP', simdi, { dakika: simdi.dakika, takim: fbScored ? 'FB' : 'RAKIP' });
  }
  if (onceki.durum !== 'DEVRE' && simdi.durum === 'DEVRE') push(marker(simdi, 'DEVRE'), 'DEVRE_ARASI', simdi);
  if (onceki.durum === 'DEVRE' && simdi.durum === 'CANLI') push(marker(simdi, 'IKINCI_YARI'), 'IKINCI_YARI', simdi);
  if (simdi.durum === 'BITTI' && onceki.durum !== 'BITTI' && (sent.has(liveKey) || durumCanli(onceki))) push(marker(simdi, 'BITTI'), 'MAC_BITTI', simdi);
  if (simdi.durum === 'ERTELENDI' && onceki.durum !== 'ERTELENDI') push(marker(simdi, 'ERTELENDI'), 'ERTELENDI', simdi);
  if (simdi.durum === 'IPTAL' && onceki.durum !== 'IPTAL') push(marker(simdi, 'IPTAL'), 'IPTAL', simdi);
  if (durumCanli(simdi)) sent.add(liveKey);
  return { olaylar, gonderilenler: sent };
}

export function maclariPenceresi(maclar, simdi = Date.now()) {
  const hatirlatma = [], takip = [];
  for (const m of maclar || []) {
    const start = Date.parse(m.tarih); if (!Number.isFinite(start)) continue;
    const delta = start - simdi;
    if (m.durum === 'PLANLI' && delta >= 14 * 60000 && delta <= 16 * 60000) hatirlatma.push(m);
    if (['PLANLI', 'CANLI', 'DEVRE'].includes(m.durum) && delta >= -180 * 60000 && delta <= 5 * 60000) takip.push(m);
  }
  return { hatirlatma, takip };
}
export function durumYukle(dosya) {
  try { const value = JSON.parse(readFileSync(dosya, 'utf8')); return value && typeof value === 'object' ? value : {}; } catch { return {}; }
}
export function durumKaydet(dosya, durum) {
  mkdirSync(dirname(dosya), { recursive: true });
  const tmp = `${dosya}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(durum), 'utf8'); renameSync(tmp, dosya);
}
