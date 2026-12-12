export const kaynak = { fetch: globalThis.fetch };
const ligler = ['tur.1', 'uefa.europa', 'uefa.champions', 'uefa.europa.conf'];
const site = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const id = x => String(x ?? '');
const num = x => Number(x?.value ?? x ?? 0) || 0;
const takimAdlari = new Map([
  ['fenerbahce', 'Fenerbah\u00e7e'], ['besiktas', 'Be\u015fikta\u015f'], ['kasimpasa', 'Kas\u0131mpa\u015fa'],
  ['istanbul basaksehir', '\u0130stanbul Ba\u015fak\u015fehir'], ['basaksehir', '\u0130stanbul Ba\u015fak\u015fehir'],
  ['caykur rizespor', '\u00c7aykur Rizespor'], ['goztepe', 'G\u00f6ztepe'], ['genclerbirligi', 'Gen\u00e7lerbirli\u011fi'],
  ['corum fk', '\u00c7orum FK'], ['eyupspor', 'Ey\u00fcpspor'], ['gaziantep', 'Gaziantep'], ['gaziantep fk', 'Gaziantep'],
  ['alanyaspor', 'Alanyaspor'], ['antalyaspor', 'Antalyaspor'], ['konyaspor', 'Konyaspor'],
  ['samsunspor', 'Samsunspor'], ['kayserispor', 'Kayserispor'], ['bodrum fk', 'Bodrum FK'],
]);
export function takimAdi(ad) { const name = String(ad ?? ''); return takimAdlari.get(name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()) || name; }

function competitie(e) { return e?.competitions?.[0] || e; }
export function cevirMac(raw) {
  const c = competitie(raw), teams = c?.competitors || [];
  const home = teams.find(t => t.homeAway === 'home') || teams[0] || {};
  const away = teams.find(t => t.homeAway === 'away') || teams[1] || {};
  const type = c?.status?.type || {};
  const name = String(type.name || '').toUpperCase();
  const state = String(type.state || '').toLowerCase();
  const description = String(type.description || '');
  const detail = String(type.detail || '');
  const label = `${description} ${detail}`.toLowerCase();
  let durum;
  if (/CANCELED|CANCELLED|ABANDONED/.test(name) || /cancel|abandon/.test(label)) durum = 'IPTAL';
  else if (name === 'STATUS_POSTPONED' || /postpon/.test(label)) durum = 'ERTELENDI';
  else if (/STATUS_(?:DELAYED|SUSPENDED)/.test(name) || /delay|suspend/.test(label)) durum = 'ERTELENDI';
  else if (/HALFTIME|HALF_TIME/.test(name) || /halftime|half time|\bht\b|break/.test(label)) durum = 'DEVRE';
  else if (/STATUS_(?:FULL_TIME|FINAL_AET|FINAL_PEN)/.test(name)) durum = 'BITTI';
  else if (name === 'STATUS_SCHEDULED' || state === 'pre') durum = 'PLANLI';
  else if (state === 'in') durum = 'CANLI';
  else if (/full time|\bfinal\b/.test(label) || state === 'post') durum = 'BITTI';
  else durum = 'PLANLI';  const score = t => num(t?.score);
  return { id: id(raw?.id || c?.id), lig: raw?.league || raw?.seasonType?.name || '', tarih: c?.date || raw?.date || '', ev: takimAdi(home.team?.displayName || home.team?.name || ''), dep: takimAdi(away.team?.displayName || away.team?.name || ''), evId: id(home.id || home.team?.id), depId: id(away.id || away.team?.id), fbEvMi: id(home.id || home.team?.id) === '436', durum, dakika: c?.status?.displayClock || null, skorEv: score(home), skorDep: score(away), olaylar: [] };
}
const typeOf = e => `${e?.type?.type || ''} ${e?.type?.text || ''}`.toLowerCase();
export function cevirOlaylar(raw, mac) {
  const events = Array.isArray(raw) ? raw : raw?.keyEvents || [];
  const result = [];
  for (const e of events) {
    const t = typeOf(e); let tur;
    if (/own.goal|own-goal|own goal/.test(t)) tur = 'KENDI_KALESINE';
    else if (/penalty.*miss|missed penalty|penalty miss/.test(t)) tur = 'PENALTI_KACTI';
    else if (/penalty.*goal|penalty scored|penalty kick/.test(t)) tur = 'PENALTI_GOL';
    else if (/second yellow/.test(t)) tur = 'IKINCI_SARI';
    else if (/red card/.test(t)) tur = 'KIRMIZI';
    else if (/yellow card/.test(t)) tur = 'SARI';
    else if (/goal/.test(t) && e.scoringPlay !== false) tur = 'GOL';
    if (!tur) continue;
    const teamId = id(e.team?.id || e.teamId), player = e.participants?.[0]?.athlete?.displayName || e.athlete?.displayName || '';
    const minute = e.clock?.displayValue || e.minute || '';
    result.push({ anahtar: `${mac?.id || ''}|${minute}|${tur}|${player}`, tur, dakika: minute, takimId: teamId, takim: teamId === id(mac?.evId) ? (mac?.fbEvMi ? 'FB' : 'RAKIP') : teamId === id(mac?.depId) ? (mac?.fbEvMi ? 'RAKIP' : 'FB') : 'RAKIP', oyuncu: player });
  }
  return result;
}
function entries(raw) { return raw?.children?.flatMap(c => c?.standings?.entries || []) || raw?.standings?.entries || []; }
export function cevirPuan(raw) {
  return entries(raw).map((e, i) => {
    const s = Object.fromEntries((e.stats || []).map(x => [x.name, num(x.value ?? x.displayValue)]));
    return { sira: s.rank || i + 1, takim: takimAdi(e.team?.displayName || e.team?.name || ''), takimId: id(e.team?.id), oynanan: s.gamesPlayed || 0, galibiyet: s.wins || 0, beraberlik: s.ties || 0, maglubiyet: s.losses || 0, atilan: s.pointsFor || 0, yenilen: s.pointsAgainst || 0, averaj: s.pointDifferential || (s.pointsFor || 0) - (s.pointsAgainst || 0), puan: s.points || 0 };
  });
}
async function getir(url) {
  let timer;
  try { const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('10 saniye zaman asimi')), 10000); }); const r = await Promise.race([kaynak.fetch(url, { method: 'GET' }), timeout]); if (!r.ok) throw new Error(`ESPN yanıtı: ${r.status}`); return await r.json(); }
  catch (e) { throw new Error(`ESPN isteği başarısız: ${e.message}`, { cause: e }); }
  finally { clearTimeout(timer); }
}
export async function takimProgrami(takimId = 436) {
  const requests = ligler.flatMap(lig => [
    { lig, url: `${site}/${lig}/teams/${encodeURIComponent(takimId)}/schedule` },
    { lig, url: `${site}/${lig}/teams/${encodeURIComponent(takimId)}/schedule?fixture=true` }
  ]);
  const results = await Promise.allSettled(requests.map(r => getir(r.url)));
  const successful = results.filter(r => r.status === 'fulfilled');
  if (!successful.length) throw new Error('ESPN programı için tüm istekler başarısız oldu');
  const all = results.flatMap((r, i) => r.status === 'fulfilled' ? (r.value.events || []).map(e => ({ ...cevirMac(e), lig: requests[i].lig })) : []);
  const map = new Map(); for (const m of all) map.set(m.id, m);
  return [...map.values()].sort((a, b) => Date.parse(a.tarih) - Date.parse(b.tarih));
}
export async function canliMac(lig, macId) {
  const [board, summary] = await Promise.all([getir(`${site}/${lig}/scoreboard`), getir(`${site}/${lig}/summary?event=${encodeURIComponent(macId)}`)]);
  const raw = [...(board.events || []), ...(summary.header?.competitions || []).map(c => ({ ...c, id: macId, league: lig }))].find(e => id(e.id) === id(macId));
  if (!raw) throw new Error(`Maç bulunamadı: ${macId}`);
  const mac = { ...cevirMac({ ...raw, league: lig }), olaylar: [] };
  mac.olaylar = cevirOlaylar(summary, mac); return mac;
}
export async function puanDurumu(lig) { return cevirPuan(await getir(`https://site.api.espn.com/apis/v2/sports/soccer/${lig}/standings`)); }
