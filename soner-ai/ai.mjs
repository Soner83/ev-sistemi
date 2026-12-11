// Opsiyonel AI. Model adı ve anahtar ayarlı değilse kapalıdır; model adı varsayılmaz.
import fs from 'node:fs'; import path from 'node:path';
import { odaAdi } from './oda.mjs';

export function aiOlustur({ apiKey, baseUrl = 'https://api.anthropic.com', model, gunlukLimit = 50, veriDizini = './veri', fetchFn = fetch, simdi = () => new Date() }) {
  const kullanilabilir = !!(apiKey && model);
  const neden = kullanilabilir ? null : 'Model adı/anahtar ayarlı değil';
  const gun = () => simdi().toISOString().slice(0, 10);
  const kFile = path.join(veriDizini, 'kullanim.json');
  const hataYaz = m => { try { fs.mkdirSync(veriDizini, { recursive: true }); fs.appendFileSync(path.join(veriDizini, 'hata.log'), JSON.stringify({ zaman: simdi().toISOString(), mesaj: String(m).split(apiKey || '\u0000').join('***') }) + '\n'); } catch { /* log yazılamazsa sessiz */ } };
  const kullanim = () => { try { const k = JSON.parse(fs.readFileSync(kFile, 'utf8')); return k.tarih === gun() ? k : { tarih: gun(), sayi: 0 }; } catch { return { tarih: gun(), sayi: 0 }; } };

  async function sor(soru, cihazlar) {
    if (!kullanilabilir) throw new Error(neden);
    const k = kullanim();
    if (k.sayi >= gunlukLimit) { const e = new Error('Günlük AI limiti doldu'); hataYaz(e.message); throw e; }
    const ozet = cihazlar.map(c => `${c.ad} | ${odaAdi(c)} | ${c.tur} | ${c.cevrimici ? 'çevrimiçi' : 'çevrimdışı'} | ${c.acik ? 'açık' : 'kapalı'} | ${c.detay ?? ''}`).join('\n');
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetchFn(`${baseUrl}/v1/messages`, {
        method: 'POST', signal: ctl.signal,
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: 400, system: "Sen SONER AI'sın. Yalnızca verilen ev durum özetine dayan, uydurma, cihaz kontrol etme, Türkçe ve kısa cevap ver.", messages: [{ role: 'user', content: `${soru}\n\nEv durumu:\n${ozet}` }] }),
      });
      const j = await r.json().catch(() => null);
      if (!r.ok) throw new Error(`AI HTTP ${r.status}`);
      const metin = (j && j.content || []).filter(x => x.type === 'text').map(x => x.text).join('\n').trim();
      if (!metin) throw new Error('AI boş yanıt verdi');
      fs.mkdirSync(veriDizini, { recursive: true }); fs.writeFileSync(kFile, JSON.stringify({ tarih: gun(), sayi: k.sayi + 1 }));
      return metin;
    } catch (e) { const m = e.name === 'AbortError' ? 'AI zaman aşımı' : e.message; hataYaz(m); throw new Error(m); }
    finally { clearTimeout(t); }
  }
  return { kullanilabilir, neden, sor };
}
