// Smart Life lambader (YATAK O. LAMBADER) renk testi — CANLI cihaza komut gönderir, bitince söndürüp eski rengine döndürür.
// node test-lamba.mjs      Hızlı art arda dokunuşta SON renk görünmeli ve her tek renk en geç 2,5 sn'de görünmeli.
const SN = 'dc42d7d6-fd36-4a7d-a7dd-5d33703a4254', U = 'http://192.168.1.112:1880/panel/api/devices';
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
const oku = async () => { const j = await (await fetch(U)).json(); const l = (j.data && j.data.device_list) || j.device_list || j; const s = l.find((x) => x.serial_number === SN).state; const c = s['color-rgb']; return { p: s.power.powerState, rgb: c ? [c.red, c.green, c.blue].join(',') : null, b: s.brightness.brightness }; };
const gonder = (st) => fetch(U + '/' + SN, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ state: st }) });
const yakin = (a, b) => a && b && a.split(',').every((v, i) => Math.abs(Number(v) - Number(b.split(',')[i])) <= 3);
const norm = (s) => { const a = s.split(',').map(Number), m = Math.max(...a) || 1; return a.map((v) => Math.round(v * 255 / m)).join(','); };
const rgb = (c) => ({ 'color-rgb': { red: c[0], green: c[1], blue: c[2] } });
const R = [[255,40,40],[255,140,0],[255,220,0],[40,220,90],[40,140,255],[150,70,255],[255,80,180]];
const bas = await oku(); let hata = 0;
const dogru = (ad, k, b) => { console.log((k ? 'GEÇTİ  ' : 'KALDI  ') + ad + ' ' + (b || '')); if (!k) hata++; };
await gonder({ power: { powerState: 'on' } }); await bekle(2000);
// T1: tek tek 7 renk, her biri ≤1,6 sn'de okunmalı
let yavas = 0;
for (const c of R) { const t0 = Date.now(); gonder({ power: { powerState: 'on' }, ...rgb(c) }); let g = null; for (let i = 0; i < 12; i++) { await bekle(250); const o = await oku(); if ((yakin(o.rgb, norm(c.join(','))) || yakin(o.rgb, c.join(','))) && o.b >= 95) { g = Date.now() - t0; break; } } if (g === null || g > 1600) yavas++; console.log('  renk', c.join(','), g === null ? 'GÖRÜNMEDİ ya da parlaklık düştü (son okunan ' + JSON.stringify(await oku()) + ')' : g + ' ms'); }
dogru('T1 7 rengin hepsi ≤1,6 sn', yavas === 0, 'yavaş/eksik=' + yavas);
// T2: 3 tur, art arda 4 hızlı dokunuş (300 ms arayla): son renk 4 sn içinde görünmeli
let kay = 0;
for (let tur = 0; tur < 3; tur++) { const d = [R[(tur) % 7], R[(tur + 2) % 7], R[(tur + 4) % 7], R[(tur + 5) % 7]]; for (const c of d) { gonder({ power: { powerState: 'on' }, ...rgb(c) }); await bekle(300); } await bekle(4000); const s = await oku(); if (!(yakin(s.rgb, norm(d[3].join(','))) || yakin(s.rgb, d[3].join(','))) || s.b < 95) { kay++; console.log('  tur', tur, 'beklenen', d[3].join(','), 'görülen', s.rgb); } }
dogru('T2 hızlı dokunuşta son renk kazanır (3 turun 3\'ü)', kay === 0, 'kaçan=' + kay);
// eski haline
await gonder({ ...rgb([bas.rgb.split(',')[0], bas.rgb.split(',')[1], bas.rgb.split(',')[2]].map(Number)) }); await bekle(1500);
await gonder({ power: { powerState: bas.p } }); await bekle(2000);
console.log('son durum', JSON.stringify(await oku()), '(başlangıç', JSON.stringify(bas) + ')');
console.log(hata ? hata + ' TEST KALDI' : 'TÜM TESTLER GEÇTİ'); process.exit(hata ? 1 : 0);
