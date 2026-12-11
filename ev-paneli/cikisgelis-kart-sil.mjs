// 2026-12-09: SONER SMART HOME 3D Cast kartını (UI kartı e651eca4…) iHost'tan siler; SSH sekmesindeki "bir kez" kart oluşturucuyu kapatır.
// Silme geçici bir Node-RED sekmesinden yapılır (Ev Paneli token'ı iHost'ta), sonra sekme silinir.
import fs from 'node:fs';
const kok='C:/Users/soner/Desktop/CLAUDECODE/';
const H={'x-otomasyon-token':fs.readFileSync(kok+'xiaomi-kopru/gizli/nodered-otomasyon-token.txt','utf8').trim(),'content-type':'application/json','Node-RED-API-Version':'v1'};
const B='http://192.168.1.112:1880', KART='33bcef4d-be72-460c-a9c3-1891e446b66d';
// 1) kart oluşturucu: açılışta çalışmasın
const f=await (await fetch(B+'/flow/43e0b9b85a26c073',{headers:H})).json();
fs.writeFileSync(kok+'ev-paneli/yedek/flow-ssh-web-cgkartsil-oncesi-20261211.json',JSON.stringify(f,null,1));
const k=f.nodes.find(n=>n.type==='inject'&&n.name==='kart oluştur'); k.once=false; k.name='bir kez (kapalı: kart 2026-12-11 kaldırıldı)';
console.log('ssh', (await fetch(B+'/flow/43e0b9b85a26c073',{method:'PUT',headers:H,body:JSON.stringify(f)})).status);
// 2) geçici sekme: sil + sonucu sakla
const T='gecicisil0000001', fn=String.raw`
const tok = fs.readFileSync('/data/ev-paneli-token.txt', 'utf8').trim();
const cagir = (method, yol) => new Promise((ok) => { const r = http.request({ hostname: '192.168.1.112', port: 80, path: yol, method, timeout: 15000,
  headers: { Authorization: 'Bearer ' + tok } }, (res) => { let b = ''; res.on('data', (d) => b += d); res.on('end', () => ok(res.statusCode + ' ' + b.slice(0, 300))); });
  r.on('error', (e) => ok('hata ' + e.message)); r.end(); });
const sil = await cagir('DELETE', '/open-api/v1/rest/ui/cards/${KART}');
const liste = await cagir('GET', '/open-api/v1/rest/ui/cards');
global.set('kartSil', { sil, varMi: liste.includes('${KART}') });
return null;`;
const gec={id:T,label:'geçici kart sil',nodes:[
 {id:'gecicisil0000002',z:T,type:'inject',once:true,onceDelay:'1',props:[],repeat:'',crontab:'',topic:'',x:150,y:60,wires:[['gecicisil0000003']]},
 {id:'gecicisil0000003',z:T,type:'function',name:'sil',func:fn,outputs:0,libs:[{var:'fs',module:'fs'},{var:'http',module:'http'}],x:350,y:60,wires:[]},
 {id:'gecicisil0000004',z:T,type:'http in',url:'/gecici/kartsil',method:'get',upload:false,swaggerDoc:'',x:150,y:120,wires:[['gecicisil0000005']]},
 {id:'gecicisil0000005',z:T,type:'function',func:"msg.payload = global.get('kartSil') || null; return msg;",outputs:1,x:350,y:120,wires:[['gecicisil0000006']]},
 {id:'gecicisil0000006',z:T,type:'http response',x:550,y:120,wires:[]}],configs:[]};
console.log('geçici', (await fetch(B+'/flow',{method:'POST',headers:H,body:JSON.stringify(gec)})).status);
await new Promise(r=>setTimeout(r,6000));
console.log('sonuç', await (await fetch(B+'/gecici/kartsil')).text());
const tum=await (await fetch(B+'/flows',{headers:H})).json();
for(const t of tum.filter(n=>n.type==='tab'&&n.label==='geçici kart sil')) console.log('geçici sil', (await fetch(B+'/flow/'+t.id,{method:'DELETE',headers:H})).status);
