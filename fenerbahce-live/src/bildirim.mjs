import { readFileSync } from 'node:fs';
export function olustur({ anonsUrl, telegramTokenDosya, telegramSohbetDosya, kuru = true, fetch: fetchFn = globalThis.fetch, bekle = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const kuyruk = Promise.resolve();
  const kayit = kuru && typeof kuru === 'object' ? kuru.gonderilenler || (kuru.gonderilenler = []) : [];
  let tail = kuyruk, sonAnons = 0;
  async function anonsGonder(metin, hedef = 'hepsi') {
    const run = async () => {
      const aralik = 8000 - (Date.now() - sonAnons); if (sonAnons && aralik > 0) await bekle(aralik);
      const body = { metin: String(metin).slice(0, 180), hedef };
      if (kuru) { kayit.push({ kanal: 'anons', ...body }); sonAnons = Date.now(); return { ok: true, kuru: true }; }
      for (let i = 0; i < 3; i++) {
        try { const res = await fetchFn(anonsUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); sonAnons = Date.now(); if (res.status !== 429) return res; }
        catch (e) { if (i === 2) throw e; }
        if (i < 2) await bekle(45000);
      }
      return { ok: false, status: 429 };
    };
    const p = tail.then(run, run); tail = p.catch(() => {}); return p;
  }
  async function telegramGonder(metin) {
    if (kuru) { kayit.push({ kanal: 'telegram', metin: String(metin) }); return { ok: true, kuru: true }; }
    try {
      const token = readFileSync(telegramTokenDosya, 'utf8').trim(), chat = readFileSync(telegramSohbetDosya, 'utf8').trim();
      const url = `https://api.telegram.org/bot${token}/sendMessage`, body = new URLSearchParams({ chat_id: chat, text: String(metin) });
      let error;
      for (let i = 0; i < 3; i++) {
        try { const res = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() }); if (res.status !== 429) { if (!res.ok) throw new Error(`Telegram HTTP ${res.status}`); return { ok: true }; } error = new Error('Telegram HTTP 429'); }
        catch (e) { error = e; }
        if (i < 2) await bekle(1000 * 2 ** i);
      }
      return { ok: false, error };
    } catch (error) { return { ok: false, error }; }
  }
  return { anonsGonder, telegramGonder };
}
