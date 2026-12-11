// Süpürge 3D harita gecikmesi testi (statik; canlıya ve süpürgeye dokunmaz).
// Çalıştır:  node build-flow.mjs && node test-supurge-gecikme.mjs
import { readFileSync } from 'fs';
import vm from 'vm';
const flow = JSON.parse(readFileSync(new URL('./kopru-flow.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('./supurge.html', import.meta.url), 'utf8');
let hata = 0;
const dogru = (ad, k, b) => { console.log((k ? 'GEÇTİ  ' : 'KALDI  ') + ad + (b ? ' → ' + b : '')); if (!k) hata++; };

// 1) Sunucu: çalışırken harita önbelleği ≤ 5 sn, boştayken eski 5 dk korunur
const harita = flow.nodes.find((n) => n.type === 'function' && n.name === 'süpürge haritası').func;
const m = /yas < \(calis \? (\d+) : (\d+)\)/.exec(harita);
dogru('T1 çalışırken harita önbelleği ≤5000 ms', m && Number(m[1]) <= 5000 && Number(m[1]) >= 2000, m ? m[1] : 'desen bulunamadı');
dogru('T2 boştayken önbellek ≥60 sn (buluta gereksiz yük yok)', m && Number(m[2]) >= 60000, m ? m[2] : '');

// 2) Sunucu: süpürge durumu çalışırken her 3 sn okunur (boştayken 6 sn)
const ana = flow.nodes.filter((n) => n.type === 'function').find((n) => n.func.includes('Süpürgeler (~6 sn'));
const sat = ana && ana.func.split('\n').find((s) => /tick % 2 === 0/.test(s));
dogru('T3 durum döngüsü çalışan süpürgeye göre hızlanır', sat && /calisiyor|duraklatildi|donuyor|vacAktif/.test(sat), sat ? sat.trim().slice(0, 140) : 'satır yok');

// 3) İstemci: harita yoklaması sabit 15 sn değil, çalışırken ≤5 sn
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((x) => x[1]);
let sozdizimi = true; try { for (const s of scripts) new vm.Script(s); } catch (e) { sozdizimi = false; console.log(e.message); }
dogru('T4 supurge.html betikleri sözdizimi hatasız', sozdizimi && scripts.length > 0);
dogru('T5 sabit 15 sn harita yoklaması kalmadı', !/setInterval\(haritaCiz,\s*15000\)/.test(html));
const ad = /(\d{4})[^\n]{0,120}temiz\.aktif|temiz\.aktif[^\n]{0,160}?(\d{4})/.exec(html);
const hizli = ad && Number(ad[1] || ad[2]) <= 5000;
dogru('T6 çalışırken (temiz.aktif) harita yoklama aralığı ≤5000 ms', hizli, ad ? (ad[1] || ad[2]) : 'desen yok');
console.log(hata ? '\n' + hata + ' TEST KALDI' : '\nTÜM TESTLER GEÇTİ');
process.exit(hata ? 1 : 0);
