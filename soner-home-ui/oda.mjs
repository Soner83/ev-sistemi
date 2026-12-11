// Oda tahmini: soner-smart-home-web/oda-esle.js içindeki KURAL tablosunun kopyası (o dosya tarayıcı yolundan import ettiği için burada kullanılamaz).
const TR = 'tr-TR';
const KURAL = [
  [['ÇOCUK'], 'Çocuk Odası'],
  [['SMART LİFE'], 'Yatak Odası'],
  [['YATAK'], 'Yatak Odası'],
  [['YEMEK'], 'Yemek Odası'],
  [['MUTFAK', 'M. PENCERE'], 'Mutfak'],
  [['OTURMA', 'O. PENCERE', 'LAMBADER', 'TV', 'PERDE', 'VANTİLATÖR', 'VANTİRATOR', 'COSA', 'KOMBİ'], 'Oturma Odası'],
  [['BANYO'], 'Banyo'],
  [['ALT KAT', 'KORİDOR'], 'Alt Kat Koridor'],
  [['ÜST KAT', 'HOLL', 'KAPI', 'DIŞ', 'MERDİVEN'], 'Üst Kat Hol'],
];
// SONER SMART HOME arayüzü kopyası (soner-ai/oda.mjs'den). Güncel eşleştirme: 2026-12-12 canlı plan + docs/gunluk-arsiv.md kaydı (kullanıcı onayı).
// Adı birebir eşleşen, odası kesin bilinen cihazlar. Kural tablosundan önce bakılır.
const KESIN = {
  'ODA SICAKLIĞI': 'Oturma Odası', 'HOL': 'Üst Kat Hol', 'ISITMA MODU': 'Üst Kat Hol',
  'ANNEM PRİZ': 'Oturma Odası', 'TABLET ŞARJİ': 'Oturma Odası', 'TABLET İNTERNETİ': 'Oturma Odası',
  'ALT KAT SÜPÜRGE': 'Yatak Odası', 'KUMANDA': 'Üst Kat Hol',
};
// Ada göre kesin Hol kuralları (alarm ile ilgili her cihaz, hub cihazları, iHost, Sonoff kamera): önce bunlara bakılır.
const HOL_PARCA = ['ALARM', 'HUB', 'IHOST', 'İHOST', 'SONOFF KAMERA'];
export function odaAdi(cihaz) {
  const b = String(cihaz.ad || '').toLocaleUpperCase(TR);
  if (KESIN[b]) return KESIN[b];
  if (HOL_PARCA.some(p => b.includes(p))) return 'Üst Kat Hol';
  for (const [p, oda] of KURAL) if (p.some(x => b.includes(x))) return oda;
  return 'Belirsiz';
}
const UST = ['Oturma Odası', 'Yemek Odası', 'Mutfak', 'Üst Kat Hol'], ALT = ['Yatak Odası', 'Çocuk Odası', 'Alt Kat Koridor', 'Banyo']; // Banyo: alt kat (kullanıcı kararı 2026-12-12)
export function katAdi(oda) { return UST.includes(oda) ? 'Üst Kat' : ALT.includes(oda) ? 'Alt Kat' : null; }

// Türkçe bulunma hâli ("-da/-de") — ekleri doğru yazmak için hazır tablo.
const BULUNMA = { 'Oturma Odası': 'Oturma Odasında', 'Yemek Odası': 'Yemek Odasında', 'Mutfak': 'Mutfakta', 'Yatak Odası': 'Yatak Odasında', 'Çocuk Odası': 'Çocuk Odasında', 'Banyo': 'Banyoda', 'Alt Kat Koridor': 'Alt kat koridorunda', 'Üst Kat Hol': 'Üst kat holünde', 'Üst Kat': 'Üst katta', 'Alt Kat': 'Alt katta' };
export const bulunma = oda => BULUNMA[oda] || oda;
