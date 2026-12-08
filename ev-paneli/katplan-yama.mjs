// Xiaomi köprüsü canlı sekmesine kat planı resmi rotası + yeni süpürge sayfası (2026-12-09)
import fs from 'node:fs';
const kok='C:/Users/soner/Desktop/CLAUDECODE/';
const H={'x-otomasyon-token':fs.readFileSync(kok+'xiaomi-kopru/gizli/nodered-otomasyon-token.txt','utf8').trim(),'content-type':'application/json','Node-RED-API-Version':'v1'};
const X='e1f424c481c90ca1',B='http://192.168.1.112:1880';
const f=await (await fetch(B+'/flow/'+X,{headers:H})).json();
fs.writeFileSync(kok+'ev-paneli/yedek/flow-xiaomi-kopru-katplan2-oncesi-20261209.json',JSON.stringify(f,null,1));
const yeni=JSON.parse(fs.readFileSync(kok+'xiaomi-kopru/kopru-flow.json','utf8')).nodes;
const sayfa=f.nodes.find(n=>n.type==='function'&&n.name==='süpürge sayfası');
sayfa.func=yeni.find(n=>n.type==='function'&&n.name==='süpürge sayfası').func;
f.nodes=f.nodes.filter(n=>!n.id.startsWith('xmkplan'));
for(const n of yeni.filter(n=>n.id.startsWith('xmkplan'))) f.nodes.push(n);
const r=await fetch(B+'/flow/'+X,{method:'PUT',headers:H,body:JSON.stringify(f)});console.log(r.status,await r.text());
