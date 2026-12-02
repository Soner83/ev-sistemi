// SONER SMART HOME – NSPanel EU (480x320 yatay) TJC arayüz tanımı.
// Tek kaynak: sayfalar, bileşenler, olay kodları, yazı tipleri, resimler.
// Çalıştır: node araclar/arayuz-yap.mjs
//   → tjc/arayuz.json            (resim üretici ve önizleme bunu okur)
//   → tjc/BILESEN-LISTESI.md     (USART HMI editöründe kurulum listesi)
//   + doğrulama (ekran sınırı, çakışma, ad uzunluğu, yazı tipi karakterleri, TJC komutları)
// Hiçbir cihaza bağlanmaz.
import { writeFileSync, mkdirSync } from 'fs';

const W = 480, H = 320;
const kok = new URL('../', import.meta.url);

// ---- Renkler (RGB → TJC RGB565) ----
export const RENK = {
  zemin1: '#05060d', zemin2: '#0d0822', kart: '#11132a', cizgi: '#262a52',
  mavi: '#00d4ff', mor: '#a64dff', beyaz: '#ffffff', gri: '#8f97b8', acikmor: '#c9b6ff', acikmavi: '#9fefff',
  gece: '#7a5cff', gecegri: '#5b5f80',
};
const r565 = (hex) => { const n = parseInt(hex.slice(1), 16); const r = n >> 16, g = (n >> 8) & 255, b = n & 255; return ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3); };

// ---- Yazı tipleri (TJC yazı tipi üreticisi; kodlama iso-8859-9 = Türkçe) ----
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const TR = 'ÇĞİÖŞÜçğıöşü°·';
export const FONT = [
  { id: 0, ad: 'f16', boy: 16, kalinlik: 'normal', karakterler: ASCII + TR, not: 'Tarih, durum yazıları' },
  { id: 1, ad: 'f24', boy: 24, kalinlik: 'normal', karakterler: ASCII + TR, not: 'Gece tarih/derece' },
  { id: 2, ad: 'r40', boy: 40, kalinlik: 'ince', karakterler: '0123456789:,.%°- ', not: 'Saat (üst), oda sıcaklığı' },
  { id: 3, ad: 'r72', boy: 72, kalinlik: 'ince', karakterler: '0123456789:', not: 'Gece saati' },
];

// ---- Resimler (hepsi 480x320, sırası = TJC resim no) ----
export const RESIM = ['ana_kapali', 'ana_acik', 'perde_normal', 'perde_basili', 'led_kapali', 'led_acik', 'gece'];
const P = (ad) => RESIM.indexOf(ad);

// ---- Olay kodu yardımcıları (TJC dili) ----
const gonder = (s) => [`prints "${s}",0`, 'printh FF FF FF'];
const dokun = (anahtar) => ['sys0=0', ...gonder('D:' + anahtar)];
const sayfaGir = (ad) => ['sys0=0', ...gonder('P:' + ad)];
const bosSayac = ['sys0++', 'if(sys0>=60)', '{', '  page gece', '}'];

// ---- Ortak üst şerit (her sayfada saat) ----
const saat = (pic) => ({ tur: 't', ad: 't_saat', x: 330, y: 4, w: 140, h: 40, font: 2, pco: 'beyaz', xcen: 2, sta: 'crop', picc: pic, txt: '21:47', txt_maxl: 5 });
const geri = (picc, picc2) => ({ tur: 'b', ad: 'b_geri', x: 8, y: 6, w: 96, h: 36, sta: 'crop', picc, picc2, txt: '', olay: { serbest: ['sys0=0', 'page ana'] }, cizim: { tip: 'geri' } });
const zamanlayici = { tur: 'tm', ad: 'tm0', tim: 1000, en: 1, olay: { zaman: bosSayac } };

// ---- ANA SAYFA ----
const KX = [138, 222, 306, 390], KW = 78, KY = [56, 187], KH = 125;
const anaKutular = [
  ['av1', 'AVİZE 1', 'avize', 'avize1', 'mor'], ['av2', 'AVİZE 2', 'avize', 'avize2', 'mor'],
  ['hol', 'HOL', 'ampul', 'hol', 'mor'], ['mut', 'MUTFAK', 'ampul', 'mutfak', 'mor'],
  ['yem', 'YEMEK|ODASI', 'ampul', 'yemek', 'mor'], ['per', 'PERDE ›', 'perde', 'git_perde', 'mavi'],
  ['led', 'LED ›', 'led', 'git_led', 'mavi'], ['hep', 'HEPSİNİ|KAPAT', 'guc', 'hepsikapat', 'kesik'],
];
const anaBilesen = [saat(0),
  { tur: 't', ad: 't_tarih', x: 14, y: 27, w: 260, h: 18, font: 0, pco: 'gri', xcen: 0, sta: 'crop', picc: 0, txt: '2 Aralık Salı', txt_maxl: 24 },
  { tur: 't', ad: 't_sic', x: 12, y: 120, w: 116, h: 48, font: 2, pco: 'mavi', xcen: 1, sta: 'crop', picc: 0, txt: '21,4°', txt_maxl: 6 },
  { tur: 't', ad: 't_nem', x: 14, y: 184, w: 112, h: 20, font: 0, pco: 'acikmor', xcen: 1, sta: 'crop', picc: 0, txt: 'Nem %62', txt_maxl: 8 },
];
anaKutular.forEach(([k, etiket, ikon, anahtar, renk], i) => {
  const x = KX[i % 4], y = KY[Math.floor(i / 4)];
  const gitme = anahtar.startsWith('git_');
  const olay = gitme ? ['sys0=0', `page ${anahtar.slice(4)}`] : dokun(anahtar);
  if (k === 'hep') anaBilesen.push({ tur: 'b', ad: 'b_hep', x, y, w: KW, h: KH, sta: 'crop', picc: 0, picc2: 1, txt: '', olay: { serbest: olay }, cizim: { tip: 'kutu', etiket, ikon, renk } });
  else {
    anaBilesen.push({ tur: 'q', ad: 'q_' + k, x, y, w: KW, h: KH, picc: 0, olay: { serbest: olay }, cizim: { tip: 'kutu', etiket, ikon, renk } });
    anaBilesen.push({ tur: 't', ad: 's_' + k, x: x + 3, y: y + 100, w: KW - 6, h: 18, font: 0, pco: 'gri', xcen: 1, sta: 'crop', picc: 0, txt: 'Kapalı', txt_maxl: 10, durumYazisi: true });
  }
});
anaBilesen.push(zamanlayici);

// ---- PERDE SAYFASI ----
const PX = [10, 166, 322], PW = 148;
const perdeBilesen = [geri(P('perde_normal'), P('perde_basili')), saat(P('perde_normal'))];
[['p1', 'PERDE 1'], ['p2', 'PERDE 2'], ['p12', 'İKİSİ BİRDEN']].forEach(([k, baslik], i) => {
  const x = PX[i];
  if (k !== 'p12') {
    perdeBilesen.push({ tur: 'j', ad: 'j_' + k, x: x + 12, y: 92, w: PW - 24, h: 12, val: 60, bco: '#1d2045', pco: 'mavi' });
    perdeBilesen.push({ tur: 't', ad: 's_' + k, x: x + 6, y: 110, w: PW - 12, h: 18, font: 0, pco: 'acikmavi', xcen: 1, sta: 'crop', picc: P('perde_normal'), txt: '%60 açık', txt_maxl: 12, durumYazisi: true });
  }
  [['ac', 'AÇ', 140, 'yukari'], ['dur', 'DURDUR', 196, 'dur'], ['kapat', 'KAPAT', 252, 'asagi']].forEach(([is, et, by, ik]) =>
    perdeBilesen.push({ tur: 'b', ad: `b_${k}${is}`.slice(0, 14), x: x + 10, y: by, w: PW - 20, h: 50, sta: 'crop', picc: P('perde_normal'), picc2: P('perde_basili'), txt: '', olay: { serbest: dokun(`${k}_${is}`) }, cizim: { tip: 'tus', etiket: et, ikon: ik } }));
  perdeBilesen.push({ tur: 'not', kart: { x, y: 52, w: PW, h: 260, baslik } });
});
perdeBilesen.push(zamanlayici);

// ---- LED SAYFASI (6 LED ayrı) ----
const LEDLER = ['TV LED', 'PERDE LED', 'MUTFAK LED', 'MUTFAK LED 2', 'KAPI ÜSTÜ LED', 'ÇOCUK ODASI LED']; // sıra = node-red/mantik.js led0..led5
const ledBilesen = [geri(P('led_kapali'), P('led_acik')), saat(P('led_kapali'))];
LEDLER.forEach((et, i) => {
  const x = PX[i % 3], y = [52, 158][Math.floor(i / 3)];
  ledBilesen.push({ tur: 'q', ad: 'q_led' + i, x, y, w: PW, h: 100, picc: P('led_kapali'), olay: { serbest: dokun('led' + i) }, cizim: { tip: 'ledkutu', etiket: et } });
  ledBilesen.push({ tur: 't', ad: 's_led' + i, x: x + 58, y: y + 58, w: 84, h: 18, font: 0, pco: 'gri', xcen: 0, sta: 'crop', picc: P('led_kapali'), txt: 'Kapalı', txt_maxl: 10, durumYazisi: true });
});
ledBilesen.push({ tur: 'b', ad: 'b_ledac', x: 10, y: 266, w: 226, h: 46, sta: 'crop', picc: P('led_kapali'), picc2: P('led_acik'), txt: '', olay: { serbest: dokun('ledhepsi_ac') }, cizim: { tip: 'tus', etiket: 'TÜMÜNÜ AÇ', ikon: 'led' } });
ledBilesen.push({ tur: 'b', ad: 'b_ledkap', x: 244, y: 266, w: 226, h: 46, sta: 'crop', picc: P('led_kapali'), picc2: P('led_acik'), txt: '', olay: { serbest: dokun('ledhepsi_kapat') }, cizim: { tip: 'tus', etiket: 'TÜMÜNÜ KAPAT', ikon: 'guc' } });
ledBilesen.push(zamanlayici);

// ---- GECE SAYFASI ----
const geceBilesen = [
  { tur: 't', ad: 't_saat', x: 0, y: 70, w: 480, h: 80, font: 3, pco: 'gece', xcen: 1, sta: 'crop', picc: P('gece'), txt: '21:47', txt_maxl: 5 },
  { tur: 't', ad: 't_tarih', x: 0, y: 162, w: 480, h: 28, font: 1, pco: 'gecegri', xcen: 1, sta: 'crop', picc: P('gece'), txt: '2 Aralık Salı', txt_maxl: 24 },
  { tur: 't', ad: 't_sic', x: 0, y: 200, w: 480, h: 28, font: 1, pco: 'gecegri', xcen: 1, sta: 'crop', picc: P('gece'), txt: '21,4° · Nem %62', txt_maxl: 24 },
];

export const SAYFALAR = [
  { id: 0, ad: 'ana', pic: P('ana_kapali'), gir: sayfaGir('ana'), dokunma: ['sys0=0'], bilesen: anaBilesen },
  { id: 1, ad: 'perde', pic: P('perde_normal'), gir: sayfaGir('perde'), dokunma: ['sys0=0'], bilesen: perdeBilesen },
  { id: 2, ad: 'led', pic: P('led_kapali'), gir: sayfaGir('led'), dokunma: ['sys0=0'], bilesen: ledBilesen },
  { id: 3, ad: 'gece', pic: P('gece'), gir: sayfaGir('gece'), dokunma: ['sys0=0', 'dim=100', 'page ana'], bilesen: geceBilesen },
];
export const PROGRAM_S = ['bkcmd=0', 'baud=115200', 'dim=100', 'sys0=0', 'page 0'];

// ---- Dinamik metin örnekleri (yazı tipi kapsamı için) ----
export const GUNLER = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
export const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const DINAMIK = [
  ...GUNLER, ...AYLAR, 'Açık', 'Kapalı', 'Yok', 'Hata', 'Nem %62', '%100 açık', 'Kapalı', 'Açılıyor', 'Kapanıyor', '3 açık', '--,-°', '21,4° · Nem %62', '-5,0°',
];

// ---- Doğrulama ----
const hatalar = [], uyarilar = [];
const TJC_KOMUT = /^(sys0=0|sys0\+\+|if\(sys0>=60\)|\{|\}|page (ana|perde|led|gece|0)|prints "[^"]+",0|printh FF FF FF|dim=100|bkcmd=0|baud=115200)$/;
const ISO88599 = (ch) => { const c = ch.codePointAt(0); return c < 0x7f || 'ÇĞİÖŞÜçğıöşü°·'.includes(ch); };
for (const s of SAYFALAR) {
  const adlar = new Set();
  const dokunan = [];
  for (const b of s.bilesen) {
    if (b.tur === 'not') continue;
    if (adlar.has(b.ad)) hatalar.push(`${s.ad}: ${b.ad} iki kez`);
    adlar.add(b.ad);
    if (b.ad.length > 14) hatalar.push(`${s.ad}: ${b.ad} adı 14 harften uzun`);
    if (!/^[a-z0-9_]+$/.test(b.ad)) hatalar.push(`${s.ad}: ${b.ad} adında geçersiz harf`);
    if (b.tur !== 'tm') {
      if (b.x < 0 || b.y < 0 || b.x + b.w > W || b.y + b.h > H) hatalar.push(`${s.ad}: ${b.ad} ekran dışında`);
      if (b.olay) dokunan.push(b);
      if (b.font !== undefined) {
        const f = FONT[b.font];
        if (b.h < f.boy) hatalar.push(`${s.ad}: ${b.ad} yüksekliği ${b.h} < yazı ${f.boy}`);
        for (const ch of b.txt) if (!f.karakterler.includes(ch)) hatalar.push(`${s.ad}: ${b.ad} "${ch}" ${f.ad} içinde yok`);
      }
      if (b.sta === 'crop' && (b.picc < 0 || b.picc >= RESIM.length)) hatalar.push(`${s.ad}: ${b.ad} resim no yanlış`);
    }
    const kodlar = [...(b.olay?.serbest || []), ...(b.olay?.zaman || [])];
    for (const k of kodlar) {
      if (!TJC_KOMUT.test(k.trim())) hatalar.push(`${s.ad}.${b.ad}: bilinmeyen komut "${k}"`);
      for (const ch of k) if (!ISO88599(ch)) hatalar.push(`${s.ad}.${b.ad}: kodda iso-8859-9 dışı karakter "${ch}"`);
    }
  }
  for (let i = 0; i < dokunan.length; i++) for (let j = i + 1; j < dokunan.length; j++) {
    const a = dokunan[i], b = dokunan[j];
    if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) hatalar.push(`${s.ad}: ${a.ad} ile ${b.ad} dokunma alanı çakışıyor`);
    }
  for (const b of dokunan) if (b.w < 44 || b.h < 34) uyarilar.push(`${s.ad}: ${b.ad} dokunma alanı küçük (${b.w}x${b.h})`);
  for (const k of [...s.gir, ...s.dokunma]) if (!TJC_KOMUT.test(k)) hatalar.push(`${s.ad}: sayfa olayı bilinmeyen "${k}"`);
}
for (const t of DINAMIK) for (const ch of t) {
  if (!FONT[0].karakterler.includes(ch)) hatalar.push(`f16 yazı tipinde "${ch}" yok (${t})`);
  if (!FONT[1].karakterler.includes(ch)) hatalar.push(`f24 yazı tipinde "${ch}" yok (${t})`);
}
for (const f of FONT) for (const ch of f.karakterler) if (!ISO88599(ch)) hatalar.push(`${f.ad}: "${ch}" iso-8859-9'da yok`);
// Sayfa olaylarındaki dokunma anahtarları (Berry bunları tanımalı)
export const ANAHTARLAR = [...new Set(SAYFALAR.flatMap(s => s.bilesen.flatMap(b => [...(b.olay?.serbest || [])]).filter(k => k.startsWith('prints "D:')).map(k => k.slice(10, -3))))];

// ---- Çıktılar ----
const cikti = { ekran: { w: W, h: H, model: 'TJC4832T135_011 (NSPanel EU, yatay)', kodlama: 'iso-8859-9' }, renk: RENK, renk565: Object.fromEntries(Object.entries(RENK).map(([k, v]) => [k, r565(v)])), font: FONT, resim: RESIM, program_s: PROGRAM_S, sayfalar: SAYFALAR, anahtarlar: ANAHTARLAR, gunler: GUNLER, aylar: AYLAR };
mkdirSync(new URL('tjc/', kok), { recursive: true });
writeFileSync(new URL('tjc/arayuz.json', kok), JSON.stringify(cikti, null, 1));

// Kurulum listesi
const renk = (v) => (v && RENK[v] ? `${RENK[v]} (${r565(RENK[v])})` : v ?? '');
let md = `# TJC kurulum listesi (otomatik üretildi – elle düzenlemeyin)\n\nKaynak: \`araclar/arayuz-yap.mjs\`. Editör: **USART HMI** (TJC). Proje: cihaz **TJC4832T135_011**, yatay (90°), kodlama **iso-8859-9**.\n\n`;
md += `## Resimler (sırayla ekle)\n\n| No | Dosya |\n|---|---|\n` + RESIM.map((r, i) => `| ${i} | resimler/${r}.png |`).join('\n') + '\n\n';
md += `## Yazı tipleri (Araçlar → Yazı tipi üretici)\n\n| No | Ad | Boy | Karakterler |\n|---|---|---|---|\n` + FONT.map(f => `| ${f.id} | ${f.ad} | ${f.boy} | \`${f.karakterler.replace(/\|/g, '\\|').replace(/`/g, 'ˋ')}\` |`).join('\n') + '\n\n';
md += `## program.s\n\n\`\`\`\n${PROGRAM_S.join('\n')}\n\`\`\`\n\n`;
for (const s of SAYFALAR) {
  md += `## Sayfa ${s.id}: ${s.ad} (arka plan resmi ${s.pic})\n\n- Sayfaya giriş (Postinitialize):\n\`\`\`\n${s.gir.join('\n')}\n\`\`\`\n- Sayfaya dokunma (Touch Press):\n\`\`\`\n${s.dokunma.join('\n')}\n\`\`\`\n\n| Ad | Tür | x | y | w | h | Yazı tipi | Renk (pco) | sta | picc / picc2 | Başlangıç yazısı |\n|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const b of s.bilesen) if (b.tur !== 'not') md += `| ${b.ad} | ${b.tur} | ${b.x ?? ''} | ${b.y ?? ''} | ${b.w ?? ''} | ${b.h ?? ''} | ${b.font ?? ''} | ${renk(b.pco)} | ${b.sta === 'crop' ? 'kırpma resmi' : ''} | ${b.picc ?? ''}${b.picc2 !== undefined ? ' / ' + b.picc2 : ''} | ${b.txt ?? ''}${b.tim ? 'tim=' + b.tim + ' en=1' : ''}${b.val !== undefined ? 'val=' + b.val + ' bco=' + b.bco : ''} |\n`;
  for (const b of s.bilesen) {
    const o = b.olay; if (!o) continue;
    md += `\n**${b.ad}** – ${o.zaman ? 'Zamanlayıcı olayı' : 'Dokunma bırakma (Touch Release)'}:\n\`\`\`\n${(o.serbest || o.zaman).join('\n')}\n\`\`\`\n`;
  }
  md += '\n';
}
writeFileSync(new URL('tjc/BILESEN-LISTESI.md', kok), md);

const say = SAYFALAR.reduce((a, s) => a + s.bilesen.filter(b => b.tur !== 'not').length, 0);
console.log(`Sayfa ${SAYFALAR.length}, bileşen ${say}, resim ${RESIM.length}, yazı tipi ${FONT.length}, dokunma anahtarı ${ANAHTARLAR.length}`);
console.log('Anahtarlar:', ANAHTARLAR.join(' '));
uyarilar.forEach(u => console.log('UYARI', u));
if (hatalar.length) { hatalar.forEach(h => console.log('HATA', h)); process.exit(1); }
console.log('Doğrulama: HATA YOK');
