import fs from 'node:fs';
const kok='C:/Users/soner/Desktop/CLAUDECODE/';
const A="if (j.robot) { const p = es(j.robot); disk(p, '#1d4ed8', 6.5 * s, yuvada);";
const A2="if (j.robot) { const p = es(j.robot); if (D === 'alt' && yuvada && p) p.y += 0.085; /* komodin görünsün */ disk(p, '#1d4ed8', 6.5 * s, yuvada);";
let t=fs.readFileSync(kok+'xiaomi-kopru/supurge.html','utf8'); if(!t.includes(A))throw 'kaynak'; fs.writeFileSync(kok+'xiaomi-kopru/supurge.html',t.replace(A,()=>A2));
const H={'x-otomasyon-token':fs.readFileSync(kok+'xiaomi-kopru/gizli/nodered-otomasyon-token.txt','utf8').trim(),'content-type':'application/json','Node-RED-API-Version':'v1'};
const U='http://192.168.1.112:1880/flow/e1f424c481c90ca1';
const f=await (await fetch(U,{headers:H})).json();
fs.writeFileSync(kok+'ev-paneli/yedek/flow-xiaomi-sehpa-oncesi-20261211c.json',JSON.stringify(f,null,1));
let n=0;for(const x of f.nodes)if(typeof x.func==='string'&&x.func.includes(A)){x.func=x.func.replace(A,()=>A2);n++}
console.log(n,(await fetch(U,{method:'PUT',headers:H,body:JSON.stringify(f)})).status);
