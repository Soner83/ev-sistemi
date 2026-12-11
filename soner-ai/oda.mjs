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
// Adı birebir eşleşen, odası kesin bilinen cihazlar (kullanıcı onayı 2026-12-11). Kural tablosundan önce bakılır.
// ANNEM PRİZ ve TABLET İNTERNETİ bilerek 'Belirsiz' bırakılır (kullanıcı kararı 2026-12-12).
const KESIN = {
  'ODA SICAKLIĞI': 'Oturma Odası', 'HOL': 'Üst Kat Hol',
  'ISITMA MODU': 'Üst Kat Hol', 'ALARM KURULU': 'Üst Kat Hol', 'ALARM KUR !': 'Üst Kat Hol', 'TABLET ŞARJİ': 'Üst Kat Hol',
  'HUB LAMBASI': 'Üst Kat Hol', 'HUB IŞIK SEVİYESİ': 'Üst Kat Hol',
  'KUMANDA': 'Oturma Odası', 'SONOFF KAMERASI': 'Oturma Odası',
};
export function odaAdi(cihaz) {
  const b = String(cihaz.ad || '').toLocaleUpperCase(TR);
  if (KESIN[b]) return KESIN[b];
  for (const [p, oda] of KURAL) if (p.some(x => b.includes(x))) return oda;
  return 'Belirsiz';
}
const UST = ['Oturma Odası', 'Yemek Odası', 'Mutfak', 'Üst Kat Hol'], ALT = ['Yatak Odası', 'Çocuk Odası', 'Alt Kat Koridor', 'Banyo']; // Banyo: alt kat (kullanıcı kararı 2026-12-12)
export function katAdi(oda) { return UST.includes(oda) ? 'Üst Kat' : ALT.includes(oda) ? 'Alt Kat' : null; }

// Türkçe bulunma hâli ("-da/-de") — ekleri doğru yazmak için hazır tablo.
const BULUNMA = { 'Oturma Odası': 'Oturma Odasında', 'Yemek Odası': 'Yemek Odasında', 'Mutfak': 'Mutfakta', 'Yatak Odası': 'Yatak Odasında', 'Çocuk Odası': 'Çocuk Odasında', 'Banyo': 'Banyoda', 'Alt Kat Koridor': 'Alt kat koridorunda', 'Üst Kat Hol': 'Üst kat holünde', 'Üst Kat': 'Üst katta', 'Alt Kat': 'Alt katta' };
export const bulunma = oda => BULUNMA[oda] || oda;
