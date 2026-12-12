// 2026-12-12: 3D Cast kartını (baca0788…) iHost'tan siler (geçici Node-RED sekmesi, sonra sekme silinir).
import fs from 'node:fs';
const kok='C:/Users/soner/Desktop/CLAUDECODE/';
const H={'x-otomasyon-token':fs.readFileSync(kok+'xiaomi-kopru/gizli/nodered-otomasyon-token.txt','utf8').trim(),'content-type':'application/json','Node-RED-API-Version':'v1'};
const B='http://192.168.1.112:1880', KART='baca0788-8a1b-4398-88d5-6b19ac97c9b2', T='geciciSilKart01';
const fn=String.raw`
const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
const cagir = (method, yol) => new Promise((ok) => { const r = http.request({ hostname: '192.168.1.112', port: 80, path: yol, method, timeout: 15000,
  headers: { Authorization: 'Bearer ' + tok } }, (res) => { let b = ''; res.on('data', (d) => b += d); res.on('end', () => ok(res.statusCode + ' ' + b.slice(0, 300))); });
  r.on('error', (e) => ok('hata ' + e.message)); r.end(); });
const sil = await cagir('DELETE', '/open-api/v1/rest/ui/cards/${KART}');
const liste = await cagir('GET', '/open-api/v1/rest/ui/cards');
global.set('kartSil2', { sil, varMi: liste.includes('${KART}') });
return null;`;
const gec={id:T,label:'geçici kart sil 2',nodes:[
 {id:'geciciSilKart02',z:T,type:'inject',once:true,onceDelay:'1',props:[],repeat:'',crontab:'',topic:'',x:150,y:60,wires:[['geciciSilKart03']]},
 {id:'geciciSilKart03',z:T,type:'function',name:'sil',func:fn,outputs:0,libs:[{var:'fs',module:'fs'},{var:'http',module:'http'}],x:350,y:60,wires:[]},
 {id:'geciciSilKart04',z:T,type:'http in',url:'/gecici/kartsil2',method:'get',upload:false,swaggerDoc:'',x:150,y:120,wires:[['geciciSilKart05']]},
 {id:'geciciSilKart05',z:T,type:'function',func:"msg.payload = global.get('kartSil2') || null; return msg;",outputs:1,x:350,y:120,wires:[['geciciSilKart06']]},
 {id:'geciciSilKart06',z:T,type:'http response',x:550,y:120,wires:[]}],configs:[]};
console.log('geçici', (await fetch(B+'/flow',{method:'POST',headers:H,body:JSON.stringify(gec)})).status);
await new Promise(r=>setTimeout(r,6000));
console.log('sonuç', await (await fetch(B+'/gecici/kartsil2')).text());
const t=(await (await fetch(B+'/flows',{headers:H})).json()).find(n=>n.type==='tab'&&n.label==='geçici kart sil 2');
console.log('sekme sil', t&&(await fetch(B+'/flow/'+t.id,{method:'DELETE',headers:H})).status);
