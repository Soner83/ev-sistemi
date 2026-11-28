// Node-RED sekmesi "Android Uygulama": SONER SMART HOME APK'sini ev agindan indirme sayfasi.
// GET /uygulama (sayfa)  ·  GET /uygulama/soner-smart-home.apk (dosya)
// Kullanim: node build-flow.mjs [yukle]  → flow.json; "yukle" ile ilk kez POST /flow, sonra PUT /flow/<TAB>
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';

const here = new URL('./', import.meta.url);
const kok = new URL('../', import.meta.url);
const NR = 'http://192.168.1.112:1880';
const tabDosya = new URL('tab-id.txt', here);
const TAB = existsSync(tabDosya) ? readFileSync(tabDosya, 'utf8').trim() : null;
const apkYol = new URL('SONER-SMART-HOME.apk', kok);
const apk = readFileSync(apkYol).toString('base64');
const boyut = Math.round(statSync(apkYol).size / 1024);
const tarih = new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' });

let n = 0;
const id = () => 'ssha' + String(++n).padStart(12, '0');
const nodes = [];
const add = (o) => { o.id = id(); if (TAB) o.z = TAB; nodes.push(o); return o.id; };

const sayfa = `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SONER SMART HOME · Android</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:linear-gradient(#111319,#050508);color:#fff;min-height:100vh}
main{max-width:520px;margin:0 auto;padding:28px 20px}h1{font-size:26px;margin:8px 0 4px}p,li{color:#ffffffb0;line-height:1.5}
a.b{display:block;text-align:center;background:#d9b06b;color:#1a1408;font-weight:600;font-size:18px;padding:16px;border-radius:14px;text-decoration:none;margin:22px 0}
.k{background:#ffffff10;border:1px solid #ffffff18;border-radius:18px;padding:6px 18px}small{color:#ffffff70}</style></head>
<body><main><div style="font-size:44px">🏠</div><h1>SONER SMART HOME</h1><p>Android uygulaması · ${boyut} KB · ${tarih}</p>
<a class="b" href="/uygulama/soner-smart-home.apk" download>Uygulamayı indir</a>
<div class="k"><ol><li>İndirilen <b>soner-smart-home.apk</b> dosyasına dokun.</li>
<li>"Bilinmeyen kaynaklar" uyarısı çıkarsa tarayıcıya / Dosyalar'a <b>bu kaynaktan yüklemeye izin ver</b>.</li>
<li>Yükle'ye bas, sonra Aç.</li><li>Güncelleme için aynı yolla yeniden indirip yükle (ayarlar korunur).</li></ol></div>
<p><small>Yalnız ev Wi-Fi'ında çalışır. Huawei/HarmonyOS'ta Play Protect yok; "güvenli değil" uyarısında "Yine de yükle" seçilebilir.</small></p>
</main></body></html>`;

const resH = add({ type: 'http response', name: 'html', statusCode: '200', headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }, x: 620, y: 60, wires: [] });
const fnH = add({ type: 'function', name: 'indirme sayfası', outputs: 1, x: 380, y: 60, wires: [[resH]], func: 'msg.payload = ' + JSON.stringify(sayfa) + ';\nreturn msg;' });
add({ type: 'http in', name: 'GET /uygulama', url: '/uygulama', method: 'get', upload: false, swaggerDoc: '', x: 150, y: 60, wires: [[fnH]] });

const resA = add({ type: 'http response', name: 'apk', statusCode: '200', headers: {
  'content-type': 'application/vnd.android.package-archive',
  'content-disposition': 'attachment; filename="soner-smart-home.apk"', 'cache-control': 'no-store' }, x: 620, y: 120, wires: [] });
const fnA = add({ type: 'function', name: 'apk dosyası', outputs: 1, x: 380, y: 120, wires: [[resA]], func: 'msg.payload = Buffer.from(' + JSON.stringify(apk) + ", 'base64');\nreturn msg;" });
add({ type: 'http in', name: 'GET /uygulama/soner-smart-home.apk', url: '/uygulama/soner-smart-home.apk', method: 'get', upload: false, swaggerDoc: '', x: 190, y: 120, wires: [[fnA]] });

const flow = { label: 'Android Uygulama', info: 'SONER SMART HOME Android APK indirme. Kaynak: soner-smart-home-android\\\\yayin\\\\', nodes };
if (TAB) flow.id = TAB;
writeFileSync(new URL('flow.json', here), JSON.stringify(flow));
console.log('flow.json:', nodes.length, 'düğüm, APK', boyut, 'KB, sekme', TAB ?? '(yeni)');

if (process.argv[2] === 'yukle') {
  const tok = readFileSync(new URL('xiaomi-kopru/gizli/nodered-otomasyon-token.txt', new URL('../../', import.meta.url)), 'utf8').trim();
  const r = await fetch(NR + (TAB ? '/flow/' + TAB : '/flow'), {
    method: TAB ? 'PUT' : 'POST',
    headers: { 'content-type': 'application/json', 'x-otomasyon-token': tok, 'Node-RED-Deployment-Type': 'flows' },
    body: JSON.stringify(flow) });
  const g = await r.text();
  console.log('Node-RED:', r.status, g.slice(0, 200));
  if (r.ok && !TAB) { const yeni = JSON.parse(g).id; writeFileSync(tabDosya, yeni); console.log('sekme id:', yeni); }
}
