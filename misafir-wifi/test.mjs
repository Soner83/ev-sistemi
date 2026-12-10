import KY from './yenile.js'; import assert from 'node:assert/strict'; import crypto from 'node:crypto';
const bayt = (n) => crypto.randomBytes(n);
// şifre üretimi
const hepsi = new Set(); for (let i = 0; i < 300; i++) { const s = KY.sifreUret(bayt, 10); assert.equal(s.length, 10); assert.match(s, /^[a-hj-km-np-z2-9]+$/); hepsi.add(s); } assert.equal(hepsi.size, 300);
const kur = (o = {}) => {
  const dosya = { 'wifi.json': { ssid: 'Misafir', guvenlik: 'WPA', sifre: 'eskiSifre1' }, 'modem.json': { oid: 'OID', adAlani: 'ssid', sifreAlani: 'psk' }, ...(o.dosya || {}) };
  const modem = { satirlar: o.satirlar || [{ ssid: 'Ana', psk: 'ANA', stack: '1,0,0,0,0,0' }, { ssid: 'Misafir', psk: 'eskiSifre1', stack: '2,0,0,0,0,0' }], yazilan: [], hata: o.yazHata, kabulYok: o.kabulYok, gizli: o.gizli };
  modem.islem = async (op, oid, v) => { if (op === 'gl') return modem.satirlar.map((x) => modem.gizli ? { ssid: x.ssid, stack: x.stack } : { ...x });
    modem.yazilan.push(v); if (modem.hata && modem.yazilan.length <= modem.hata) throw new Error('modem hata 1'); const s = modem.satirlar.find((x) => x.stack === v.stack); if (!modem.kabulYok || v.psk === 'eskiSifre1') s.psk = v.psk; return {}; };
  const d = { modemIle: async (fn) => fn(modem), oku: (a, v) => dosya[a] ?? v, yaz: (a, x) => { dosya[a] = x; }, rastgeleBayt: bayt, simdi: 1000, kaynak: 'elle', bekle: async () => {} };
  return { d, dosya, modem };
};
let t, r;
t = kur(); r = await KY.yenile(t.d); assert.equal(r.ok, true); assert.equal(t.modem.satirlar[1].psk, t.dosya['wifi.json'].sifre); assert.notEqual(t.dosya['wifi.json'].sifre, 'eskiSifre1');
assert.equal(t.modem.satirlar[0].psk, 'ANA', 'ana ağa dokunulmadı'); assert.equal(t.modem.yazilan.length, 1); assert.equal(t.modem.yazilan[0].stack, '2,0,0,0,0,0');
assert.equal(t.dosya['yedek-modem-1000.json'].satir.psk, 'eskiSifre1', 'eski satır yedeklendi');
// modem ayarı yok → hiçbir şey yazılmaz
t = kur({ dosya: { 'modem.json': null } }); t.d.oku = (a, v) => (a === 'modem.json' ? null : t.dosya[a] ?? v); r = await KY.yenile(t.d); assert.equal(r.ok, false); assert.equal(t.modem.yazilan.length, 0);
// ağ yok / ikisi aynı ad
t = kur({ satirlar: [{ ssid: 'Başka', psk: 'x', stack: '1' }] }); r = await KY.yenile(t.d); assert.equal(r.ok, false); assert.equal(t.dosya['wifi.json'].sifre, 'eskiSifre1'); assert.equal(t.modem.yazilan.length, 0);
t = kur({ satirlar: [{ ssid: 'Misafir', psk: 'a', stack: '1' }, { ssid: 'Misafir', psk: 'b', stack: '2' }] }); r = await KY.yenile(t.d); assert.equal(r.ok, false); assert.equal(t.modem.yazilan.length, 0);
// geçici yazma hatası: 2 kez dener, sonunda olur
t = kur({ yazHata: 2 }); r = await KY.yenile(t.d); assert.equal(r.ok, true); assert.equal(t.modem.yazilan.length, 3);
// hep hata: şifre DEĞİŞMEZ
t = kur({ yazHata: 99 }); r = await KY.yenile(t.d); assert.equal(r.ok, false); assert.equal(t.dosya['wifi.json'].sifre, 'eskiSifre1'); assert.equal(t.modem.satirlar[1].psk, 'eskiSifre1');
// modem kabul etmedi (geri okuma farklı): geri alınır, kart değişmez
t = kur({ kabulYok: true }); r = await KY.yenile(t.d); assert.equal(r.ok, false); assert.equal(t.dosya['wifi.json'].sifre, 'eskiSifre1'); assert.equal(t.modem.satirlar[1].psk, 'eskiSifre1');
// modem şifreyi geri okutmuyorsa (alan yok): doğrulama atlanır, yenilenir
t = kur({ gizli: true }); r = await KY.yenile(t.d); assert.equal(r.ok, true);
// şifresiz ağda yenilenmez
t = kur({ dosya: { 'wifi.json': { ssid: 'Misafir', guvenlik: 'nopass', sifre: '' } } }); r = await KY.yenile(t.d); assert.equal(r.ok, false);
console.log('hepsi geçti');
