// SONER SMART HOME (3D) canlı sekmesine ev3d.js + plan-ev.json şablonları ve kayıtlı plan (2026-12-09, kat planı resmi)
import fs from 'node:fs';
const kok='C:/Users/soner/Desktop/CLAUDECODE/';
const H={'x-otomasyon-token':fs.readFileSync(kok+'xiaomi-kopru/gizli/nodered-otomasyon-token.txt','utf8').trim(),'content-type':'application/json','Node-RED-API-Version':'v1'};
const X='b196e47a88adec23',B='http://192.168.1.112:1880',W=kok+'soner-smart-home-web/';
const f=await (await fetch(B+'/flow/'+X,{headers:H})).json();
fs.writeFileSync(kok+'ev-paneli/yedek/flow-ssh-web-katplan-oncesi-20261209.json',JSON.stringify(f,null,1));
f.nodes.find(n=>n.id==='sshwjs3dtp').template=fs.readFileSync(W+'ev3d.js','utf8');
f.nodes.find(n=>n.id==='sshwplevtp').template=fs.readFileSync(W+'plan-ev.json','utf8');
let r=await fetch(B+'/flow/'+X,{method:'PUT',headers:H,body:JSON.stringify(f)});console.log('akış',r.status);
if(process.argv[2]==='plan'){r=await fetch(B+'/ssh/api/plan',{method:'PUT',headers:{'content-type':'application/json'},body:fs.readFileSync(W+'plan-yeni.json','utf8')});console.log('plan',r.status,await r.text());}
