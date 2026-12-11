import fs from 'node:fs';
const kok='C:/Users/soner/Desktop/CLAUDECODE/';
const H={'x-otomasyon-token':fs.readFileSync(kok+'xiaomi-kopru/gizli/nodered-otomasyon-token.txt','utf8').trim(),'content-type':'application/json','Node-RED-API-Version':'v1'};
const B='http://192.168.1.112:1880';
async function yama(id,ad,fn){const f=await (await fetch(B+'/flow/'+id,{headers:H})).json();fs.writeFileSync(kok+'ev-paneli/yedek/flow-'+ad+'-oncesi-20261211b.json',JSON.stringify(f,null,1));fn(f);console.log(ad,(await fetch(B+'/flow/'+id,{method:'PUT',headers:H,body:JSON.stringify(f)})).status);}
// 1) mantar: tam şablon
await yama('c99d7ff5f7c5a8d3','casttema-kirmizisaat',f=>{f.nodes.find(x=>x.id==='ctmtp').template=fs.readFileSync(kok+'cast-tema/mantar.html','utf8');});
// 2) anons kartı CSS
await yama('e487c6f806414576','anons-butonboy',f=>{let n=0;for(const x of f.nodes){if(typeof x.template==='string'&&x.template.includes('.yaz button.haber svg{')){x.template=x.template.replace('.yaz button.haber svg{','.yaz button.haber,.yaz #gonder{width:96px;padding:0;justify-content:center;flex:none}\n.yaz button.haber svg{');n++;}}console.log('anons düğüm',n);});
// 3) süpürge sayfası
await yama('e1f424c481c90ca1','xiaomi-nokta',f=>{const A='const s = R.width / 300; // boyut ölçeği',A2='const s = R.height * 0.002453; // boyut ölçeği: yüksekliğe göre (Üst ve Alt Kat aynı boyda nokta)';
 const Bq='const disk = (p, renk, rr, hz) => { const [u, v] = ice(p, yuvada ? 3.8 : rr);',B2='const dk = 177 / Math.max(xmax + 2 * m, ymax - ymin + 2 * m); // iki katta aynı görünür boyut\n  const disk = (p, renk, rr0, hz) => { const rr = rr0 * dk; const [u, v] = ice(p, yuvada ? 3.8 : rr);';
 let n=0;for(const x of f.nodes){for(const k of ['func','template']){if(typeof x[k]==='string'&&x[k].includes(A)&&x[k].includes(Bq)){x[k]=x[k].replace(A,A2).replace(Bq,B2);n++;}}}console.log('süpürge düğüm',n);});
