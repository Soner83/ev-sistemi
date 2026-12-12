// Sahte maç simülatörü (Claude'un testi). SPEC'teki Mac biçimini üretir.
const FB = 436, RAKIP = 999;

function mac(o) {
  return {
    id: 'SIM1', lig: 'tur.1', tarih: '2026-12-13T17:00:00Z', ev: 'Fenerbahce', dep: 'Rakip FK',
    evId: FB, depId: RAKIP, fbEvMi: true, durum: 'PLANLI', dakika: null, skorEv: 0, skorDep: 0, olaylar: [],
    ...o,
  };
}
const ol = (dk, tur, takim, oyuncu) => ({
  anahtar: `SIM1|${dk}|${tur}|${oyuncu}`, tur, dakika: dk, takimId: takim === 'FB' ? FB : RAKIP, takim, oyuncu,
});

// Adım adım "canlı" görüntüler (her biri bir sorgu).
export function adimlar() {
  const g1 = ol("12'", 'GOL', 'FB', 'Oyuncu Bir');
  const s1 = ol("20'", 'SARI', 'RAKIP', 'Rakip Bir');
  const g2 = ol("33'", 'GOL', 'RAKIP', 'Rakip Iki');
  const k1 = ol("40'", 'KIRMIZI', 'FB', 'Oyuncu Iki');
  const g3 = ol("70'", 'GOL', 'FB', 'Oyuncu Uc');
  return [
    mac({}),                                                                                           // 0 planli
    mac({ durum: 'CANLI', dakika: "1'" }),                                                              // 1 basladi
    mac({ durum: 'CANLI', dakika: "12'", skorEv: 1, olaylar: [g1] }),                                   // 2 FB golu
    mac({ durum: 'CANLI', dakika: "20'", skorEv: 1, olaylar: [g1, s1] }),                               // 3 sari
    mac({ durum: 'CANLI', dakika: "33'", skorEv: 1, skorDep: 1, olaylar: [g1, s1, g2] }),               // 4 rakip golu
    mac({ durum: 'CANLI', dakika: "40'", skorEv: 1, skorDep: 1, olaylar: [g1, s1, g2, k1] }),           // 5 kirmizi
    mac({ durum: 'DEVRE', dakika: "45'", skorEv: 1, skorDep: 1, olaylar: [g1, s1, g2, k1] }),           // 6 devre arasi
    mac({ durum: 'CANLI', dakika: "46'", skorEv: 1, skorDep: 1, olaylar: [g1, s1, g2, k1] }),           // 7 ikinci yari
    mac({ durum: 'CANLI', dakika: "70'", skorEv: 2, skorDep: 1, olaylar: [g1, s1, g2, k1, g3] }),       // 8 FB golu
    mac({ durum: 'BITTI', dakika: "90'", skorEv: 2, skorDep: 1, olaylar: [g1, s1, g2, k1, g3] }),       // 9 bitti
  ];
}

export function varIptal() {
  const g1 = ol("12'", 'GOL', 'FB', 'Oyuncu Bir');
  return [
    mac({ durum: 'CANLI', dakika: "12'", skorEv: 1, olaylar: [g1] }),
    mac({ durum: 'CANLI', dakika: "15'", skorEv: 0, olaylar: [] }),
  ];
}
export const ertelenmis = () => [mac({}), mac({ durum: 'ERTELENDI' })];
export const iptal = () => [mac({}), mac({ durum: 'IPTAL' })];
export const FB_ID = FB;
