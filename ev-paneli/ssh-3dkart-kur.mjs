// 2026-12-12: SONER SMART HOME 3D Cast kartını (hava efektli /ssh/cast) iHost'ta yeniden kurar. Geçici Node-RED sekmesi, iş bitince silinir.
import fs from 'node:fs';
const kok='C:/Users/soner/Desktop/CLAUDECODE/';
const H={'x-otomasyon-token':fs.readFileSync(kok+'xiaomi-kopru/gizli/nodered-otomasyon-token.txt','utf8').trim(),'content-type':'application/json','Node-RED-API-Version':'v1'};
const B='http://192.168.1.112:1880', T='geciciKurKart001';
const fn=String.raw`
const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
const cagir = (method, govde) => new Promise((ok) => { const s = govde ? JSON.stringify(govde) : null;
  const r = http.request({ hostname: '192.168.1.112', port: 80, path: '/open-api/v1/rest/ui/cards', method, timeout: 15000,
  headers: Object.assign({ Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }, s ? { 'Content-Length': Buffer.byteLength(s) } : {}) },
  (res) => { let b = ''; res.on('data', (d) => b += d); res.on('end', () => { try { ok(JSON.parse(b)); } catch (e) { ok({ ham: b.slice(0, 200) }); } }); });
  r.on('error', (e) => ok({ hata: e.message })); if (s) r.write(s); r.end(); });
const SRC = 'http://192.168.1.112:1880/ssh/cast';
const l = await cagir('GET'); const m = JSON.stringify(l);
if (m.includes('/ssh/cast')) { global.set('kartKur', { durum: 'zaten var' }); return null; }
const r = await cagir('POST', { label: 'SONER SMART HOME 3D',
  web_settings: { default: '2×1', dimensions: [{ size: '2×1', src: SRC }, { size: '1×1', src: SRC }], drawer_component: { src: SRC } },
  cast_settings: { default: '2×2', dimensions: [{ size: '2×2', src: SRC }] } });
global.set('kartKur', { durum: r && r.error === 0 ? 'oluşturuldu' : 'hata', yanit: JSON.stringify(r).slice(0, 400) });
return null;`;
const gec={id:T,label:'geçici kart kur',nodes:[
 {id:'geciciKurKart002',z:T,type:'inject',once:true,onceDelay:'1',props:[],repeat:'',crontab:'',topic:'',x:150,y:60,wires:[['geciciKurKart003']]},
 {id:'geciciKurKart003',z:T,type:'function',name:'kur',func:fn,outputs:0,libs:[{var:'fs',module:'fs'},{var:'http',module:'http'}],x:350,y:60,wires:[]},
 {id:'geciciKurKart004',z:T,type:'http in',url:'/gecici/kartkur',method:'get',upload:false,swaggerDoc:'',x:150,y:120,wires:[['geciciKurKart005']]},
 {id:'geciciKurKart005',z:T,type:'function',func:"msg.payload = global.get('kartKur') || null; return msg;",outputs:1,x:350,y:120,wires:[['geciciKurKart006']]},
 {id:'geciciKurKart006',z:T,type:'http response',x:550,y:120,wires:[]}],configs:[]};
console.log('geçici', (await fetch(B+'/flow',{method:'POST',headers:H,body:JSON.stringify(gec)})).status);
await new Promise(r=>setTimeout(r,6000));
console.log('sonuç', await (await fetch(B+'/gecici/kartkur')).text());
console.log('sil', (await fetch(B+'/flow/'+(JSON.parse(await (await fetch(B+'/flows',{headers:H})).text()).find(n=>n.label==='geçici kart kur')||{id:T}).id,{method:'DELETE',headers:H})).status);
