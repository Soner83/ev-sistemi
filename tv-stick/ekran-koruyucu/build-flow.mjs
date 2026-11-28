// TV ekran koruyucu sayfası — Node-RED'e AYRI bir sekme olarak eklenir.
// Kullanım: node build-flow.mjs → flow.json
//   İlk yükleme: POST /flow   (yeni sekme) → Node-RED sekmeye 597a421b06a5d113 kimliğini verdi
//   Güncelleme : PUT  /flow/597a421b06a5d113  (header x-otomasyon-token)
//   Geri alma  : DELETE /flow/597a421b06a5d113
// Sayfa: http://192.168.1.112:1880/tv/ekran
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const html = readFileSync(join(here, 'ekran.html'), 'utf8');
const TAB = '597a421b06a5d113';

const nodes = [
  { id: 'tvekran0res0001', type: 'http response', z: TAB, name: 'html', statusCode: '',
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 620, y: 60, wires: [] },
  { id: 'tvekran0tpl0001', type: 'template', z: TAB, name: 'ekran.html', field: 'payload', fieldType: 'msg', format: 'html',
    syntax: 'plain', template: html, output: 'str', x: 400, y: 60, wires: [['tvekran0res0001']] },
  { id: 'tvekran0in00001', type: 'http in', z: TAB, name: 'GET /tv/ekran', url: '/tv/ekran', method: 'get', upload: false,
    swaggerDoc: '', x: 170, y: 60, wires: [['tvekran0tpl0001']] },
];

const flow = { id: TAB, label: 'TV Ekran Koruyucu', disabled: false,
  info: 'Mi TV Stick ekran koruyucusu için sayfa (saat, takvim, hava, namaz vakitleri). Diğer sekmelere dokunmaz.', nodes };
writeFileSync(join(here, 'flow.json'), JSON.stringify(flow, null, 1));
console.log('flow.json hazır:', nodes.length, 'düğüm');
