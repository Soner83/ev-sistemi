// Ev Paneli canlı sekmesine "tek istek" önbelleğini yazar (evponbellek00001). node onbellek-yama.mjs | geri
import fs from 'node:fs';
const kok='C:/Users/soner/Desktop/CLAUDECODE/';
const H={'x-otomasyon-token':fs.readFileSync(kok+'xiaomi-kopru/gizli/nodered-otomasyon-token.txt','utf8').trim(),'content-type':'application/json','Node-RED-API-Version':'v1'};
const X='evpanel0tab00001',B='http://192.168.1.112:1880';
const f=await (await fetch(B+'/flow/'+X,{headers:H})).json();
if(process.argv[2]==='geri'){const y=JSON.parse(fs.readFileSync(kok+'ev-paneli/yedek/flow-evpaneli-tekistek-oncesi-20261204.json','utf8'));const r=await fetch(B+'/flow/'+X,{method:'PUT',headers:H,body:JSON.stringify(y)});console.log('geri',r.status);process.exit();}
fs.writeFileSync(kok+'ev-paneli/yedek/flow-evpaneli-tekistek-oncesi-20261204.json',JSON.stringify(f,null,1));
const n=f.nodes.find(x=>x.id==='evponbellek00001');
n.name='önbellek (tek istek)';
n.libs=[{var:'http',module:'http'},{var:'fs',module:'fs'}];
n.func=String.raw`// 2026-12-04: cihaz listesi için iHost'a aynı anda tek istek. Önbellek 1,5 sn taze; komuttan (PUT) sonra
// gelen ilk sorgu yeniden okur ama o anda soran tüm kartlar aynı cevabı bekler (eskiden 2,5 sn herkes ayrı soruyordu).
// iHost'a kalıcı (keep-alive) bağlantı. Hata olursa eski yola (çıkış 2: token oku → iHost GET → süz) düşer.
const simdi = Date.now(), put = flow.get('devPut') || 0, o = flow.get('devOnb');
const cevap = (p) => { msg.statusCode = 200; msg.headers = { 'content-type': 'application/json', 'cache-control': 'no-store' }; msg.payload = p; return msg; };
if (o && simdi - o.t < 1500 && o.t > put) return [cevap(o.p), null];
let ajan = context.get('ajan'); if (!ajan) { ajan = new http.Agent({ keepAlive: true, maxSockets: 2 }); context.set('ajan', ajan); }
let ucus = context.get('ucus');
if (!ucus || simdi - ucus.t > 6000 || ucus.put !== put) {
  const p = new Promise((ok, red) => {
    const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
    const q = http.request({ host: '192.168.1.112', port: 80, path: '/open-api/v2/rest/devices', method: 'GET', agent: ajan, timeout: 8000, headers: { Authorization: 'Bearer ' + tok } }, (r) => {
      let g = ''; r.setEncoding('utf8'); r.on('data', (d) => g += d);
      r.on('end', () => { try { if (r.statusCode !== 200) throw new Error('durum ' + r.statusCode); const b = JSON.parse(g); if (b.error !== 0 || !b.data || !Array.isArray(b.data.device_list)) throw new Error('hata ' + b.error);
        b.data = { device_list: b.data.device_list.map(d => ({ serial_number: d.serial_number, name: d.name, display_category: d.display_category, online: d.online,
          capabilities: (d.capabilities || []).map(c => ({ capability: c.capability, name: c.name })), state: d.state || {}, toggle_names: (d.tags && d.tags.toggle) || null })) };
        ok(b); } catch (e) { red(e); } });
    });
    q.on('timeout', () => q.destroy(new Error('zaman aşımı'))); q.on('error', red); q.end();
  });
  ucus = { t: simdi, put, p: p.then((b) => { flow.set('devOnb', { t: Date.now(), p: b }); return b; }) };
  ucus.p.catch(() => {}).finally(() => { if (context.get('ucus') === ucus) context.set('ucus', null); });
  context.set('ucus', ucus);
}
try { return [cevap(await ucus.p), null]; }
catch (e) { node.warn('önbellek: ' + e.message + ' → eski yol'); return [null, msg]; }`;
const r=await fetch(B+'/flow/'+X,{method:'PUT',headers:H,body:JSON.stringify(f)});console.log(r.status,await r.text());
