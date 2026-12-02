// tjc/onizleme.html üretir: ekranın tarayıcıda birebir (480x320) taklidi.
// TJC mantığı aynen: kırpma resimleri (picc), sayfa geçişleri, 60 sn boşta gece ekranı.
// Veriler sahte (kayıtlı listeden durum); dokunuşlar HİÇBİR cihaza gitmez, yalnız sahte durumu değiştirir.
import { readFileSync, writeFileSync } from 'fs';
const kok = new URL('../', import.meta.url);
const UI = readFileSync(new URL('tjc/arayuz.json', kok), 'utf8');
const NSP = readFileSync(new URL('node-red/mantik.js', kok), 'utf8');
const LISTE = readFileSync(new URL('test/ornek-liste.json', kok), 'utf8');
const RES = JSON.parse(UI).resim.map(r => 'data:image/png;base64,' + readFileSync(new URL('tjc/resimler/' + r + '.png', kok)).toString('base64'));
const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>NSPanel önizleme</title>
<style>
body{margin:0;background:#222;font-family:'Segoe UI',Arial,sans-serif;color:#ccc;display:flex;flex-direction:column;align-items:center;gap:10px;padding:14px}
#ekran{position:relative;width:480px;height:320px;overflow:hidden;box-shadow:0 0 0 10px #111,0 0 0 12px #333;border-radius:2px;transform-origin:top center}
.b{position:absolute;background-repeat:no-repeat;cursor:pointer}
.t{position:absolute;display:flex;align-items:center;white-space:nowrap;overflow:hidden;pointer-events:none}
.j{position:absolute;border-radius:6px;overflow:hidden}.j i{display:block;height:100%}
#kayit{font:12px monospace;color:#9fefff;max-width:480px;min-height:16px}
button{font:13px 'Segoe UI'}
</style></head><body>
<div id="ekran"></div>
<div><button onclick="sayfaAc('ana')">Ana</button> <button onclick="sayfaAc('perde')">Perde</button> <button onclick="sayfaAc('led')">LED</button> <button onclick="sayfaAc('gece')">Gece</button> <label><input type="checkbox" id="buyut" onchange="ekran.style.transform=this.checked?'scale(1.6)':''"> büyüt</label></div>
<div id="kayit">Dokunuşlar yalnız bu sayfadaki sahte durumu değiştirir.</div>
<script>
const UI=${UI};
${NSP}
let LISTE=${LISTE};
const ekran=document.getElementById('ekran');
const RES=${JSON.stringify(RES)};const R=n=>RES[n];
const FONT=[16,24,40,72];
let sayfa='ana', role=[false,true], sys0=0;
const dl=()=>LISTE.data.device_list;
function kayit(s){document.getElementById('kayit').textContent=s}
function uygula(a){ // Node-RED komut planını sahte listeye uygular
  if(a==='avize1'||a==='avize2'){const i=a==='avize1'?0:1;role[i]=!role[i];kayit('Yerel röle '+(i+1)+' → '+(role[i]?'açık':'kapalı'));return}
  if(a==='hepsikapat')role=[false,false];
  const p=NSP.plan(a,LISTE); if(p.hata){kayit('Hata: '+p.hata);return}
  for(const x of p.is){const d=dl().find(z=>z.serial_number===x.sn);
    if(x.state.power)d.state.power.powerState=x.state.power.powerState;
    if(x.state.toggle)for(const k in x.state.toggle)d.state.toggle[k].toggleState=x.state.toggle[k].toggleState;
    if(x.state['motor-control']){const m=x.state['motor-control'].motorControl;d.state.percentage=d.state.percentage||{};if(m!=='stop')d.state.percentage.percentage=m==='open'?0:100}}
  kayit('POST /nspanel/api/komut {a:"'+a+'"} → '+p.is.length+' iHost komutu (sahte)');
}
const GUN=UI.gunler,AY=UI.aylar;
function ciz(){
  const s=UI.sayfalar.find(x=>x.ad===sayfa), d=NSP.durum(LISTE);
  // Berry ekran_durum() ile aynı kurallar
  const yazi={}, picc={}, val={};
  const now=new Date(); yazi.t_saat=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  yazi.t_tarih=now.getDate()+' '+AY[now.getMonth()]+' '+GUN[now.getDay()];
  const dy=v=>v===1?'Açık':v===0?'Kapalı':'Yok';
  const kutu=(k,v)=>{picc['q_'+k]=picc['s_'+k]=v===1?1:0;yazi['s_'+k]=dy(v)};
  if(sayfa==='ana'){kutu('av1',role[0]?1:0);kutu('av2',role[1]?1:0);kutu('hol',d.hol);kutu('mut',d.mutfak);kutu('yem',d.yemek);
    const n=d.led.filter(v=>v===1).length;picc.q_led=picc.s_led=n?1:0;yazi.s_led=n?n+' açık':'Kapalı';
    const pa=(d.perde[0]>0||d.perde[1]>0)?1:0;picc.q_per=picc.s_per=pa;yazi.s_per=pa?'Açık':'Kapalı';
    yazi.t_sic=d.sic?d.sic+'°':'--,-°';yazi.t_nem=d.nem!=null?'Nem %'+d.nem:''}
  if(sayfa==='led')d.led.forEach((v,i)=>{picc['q_led'+i]=picc['s_led'+i]=v===1?5:4;yazi['s_led'+i]=dy(v)});
  if(sayfa==='perde')d.perde.forEach((a,i)=>{val['j_p'+(i+1)]=Math.max(0,a);yazi['s_p'+(i+1)]=a<0?'Yok':a===0?'Kapalı':'%'+a+' açık'});
  if(sayfa==='gece')yazi.t_sic=d.sic+'° · Nem %'+d.nem;
  ekran.innerHTML='';ekran.style.background='url("'+R(s.pic)+'")';
  ekran.onclick=e=>{if(e.target===ekran){sys0=0;if(sayfa==='gece')sayfaAc('ana')}};
  for(const b of s.bilesen){ if(!b.ad||b.tur==='tm')continue;
    const el=document.createElement('div'); el.style.cssText='left:'+b.x+'px;top:'+b.y+'px;width:'+b.w+'px;height:'+b.h+'px';
    if(b.tur==='j'){el.className='j';el.style.background=b.bco;el.innerHTML='<i style="width:'+(val[b.ad]??b.val)+'%;background:linear-gradient(90deg,'+UI.renk.mavi+','+UI.renk.mor+')"></i>';ekran.append(el);continue}
    const pc=picc[b.ad]??b.picc;
    if(b.tur==='t'){el.className='t';el.style.background='url('+R(pc)+') -'+b.x+'px -'+b.y+'px';el.style.color=UI.renk[b.pco];el.style.fontSize=FONT[b.font]+'px';el.style.fontWeight=b.font>=2?300:400;
      el.style.justifyContent=['flex-start','center','flex-end'][b.xcen];el.textContent=yazi[b.ad]??b.txt;ekran.append(el);continue}
    el.className='b';el.style.backgroundImage='url("'+R(pc)+'")';el.style.backgroundPosition='-'+b.x+'px -'+b.y+'px';el.title=b.ad;
    const kod=(b.olay&&b.olay.serbest)||[];
    if(b.tur==='b'&&b.picc2!==undefined){el.onpointerdown=()=>el.style.backgroundImage='url('+R(b.picc2)+')';el.onpointerup=el.onpointerleave=()=>el.style.backgroundImage='url("'+R(b.picc)+'")'}
    el.onclick=()=>{sys0=0;for(const k of kod){const m=/^prints "D:(.+)",0$/.exec(k);if(m){uygula(m[1]);ciz()}const g=/^page (\\w+)$/.exec(k);if(g)sayfaAc(g[1])}};
    ekran.append(el)}
}
function sayfaAc(ad){sayfa=ad;sys0=0;ciz()}
setInterval(()=>{if(sayfa!=='gece'&&++sys0>=60)sayfaAc('gece')},1000);
setInterval(ciz,15000);
const q=new URLSearchParams(location.search);if(q.get('s'))sayfa=q.get('s');
ciz();
</script></body></html>`;
writeFileSync(new URL('tjc/onizleme.html', kok), html);
console.log('tjc/onizleme.html yazıldı');
