// Sahte API-Football yanıtları (gerçek servise hiç istek gitmez). Biçim API-Football v3 belgesine göre.
export const FB = { id: 611, name: 'Fenerbahce' };
export const GS = { id: 645, name: 'Galatasaray' };
export const ligler = {
  super: { id: 203, name: 'Super Lig', season: 2026, round: 'Regular Season - 16' },
  avrupa: { id: 3, name: 'UEFA Europa League', season: 2026, round: 'League Stage - 6' },
  kupa: { id: 206, name: 'Turkish Cup', season: 2026, round: 'Round of 16' },
};
const ev = (dk, takim, oyuncu, tip, detay, extra = null) => ({ time: { elapsed: dk, extra }, team: takim, player: { id: 1, name: oyuncu }, type: tip, detail: detay });

export function item({ id = 9001, tarih, kod = 'NS', dk = null, fbEv = true, rakip = GS, golFb = 0, golRk = 0, olaylar = [], lig = ligler.super }) {
  const home = fbEv ? FB : rakip, away = fbEv ? rakip : FB;
  return { fixture: { id, date: new Date(tarih).toISOString(), status: { short: kod, elapsed: dk } }, league: lig,
    teams: { home, away }, goals: { home: fbEv ? golFb : golRk, away: fbEv ? golRk : golFb }, events: olaylar };
}
// Tam bir maç senaryosu: now (ms) → API yanıt öğesi. t = vuruştan beri geçen dakika.
export function senaryo(kickoff, opt = {}) {
  const { fbEv = true, rakip = GS, lig = ligler.super, id = 9001 } = opt;
  return (now) => {
    const t = (now - kickoff) / 60000;
    let kod = 'NS', dk = null;
    if (t >= 0 && t < 47) { kod = '1H'; dk = Math.min(45, Math.floor(t)); }
    else if (t >= 47 && t < 62) { kod = 'HT'; dk = 45; }
    else if (t >= 62 && t < 110) { kod = '2H'; dk = 45 + Math.floor(t - 62); }
    else if (t >= 110) { kod = 'FT'; dk = 90; }
    const o = [];
    if (t >= 12) o.push(ev(12, FB, 'Edin Dzeko', 'Goal', 'Normal Goal'));
    if (t >= 20) o.push(ev(20, rakip, 'M. Icardi', 'Card', 'Yellow Card'));
    if (t >= 33) o.push(ev(33, rakip, 'K. Akturkoglu', 'Goal', 'Normal Goal'));
    if (t >= 75) o.push(ev(58, FB, 'F. Kadioglu', 'Card', 'Second Yellow card'));
    if (t >= 90) o.push(ev(73, FB, 'Dusan Tadic', 'Goal', 'Normal Goal'));
    const vars = t >= 104 && t < 107;   // 87' penaltı golü, 107. dakikada VAR iptali
    if (t >= 104) { o.push(ev(87, FB, 'Irfan Can Kahveci', 'Goal', 'Penalty')); }
    if (t >= 107) { o.splice(o.findIndex((e) => e.detail === 'Penalty'), 1); o.push(ev(89, FB, 'Irfan Can Kahveci', 'Var', 'Goal cancelled')); }
    const golFb = (t >= 12 ? 1 : 0) + (t >= 90 ? 1 : 0) + (vars ? 1 : 0), golRk = t >= 33 ? 1 : 0;
    return item({ id, tarih: kickoff, kod, dk, fbEv, rakip, golFb, golRk, olaylar: o, lig });
  };
}
export function satir(rank, takim, puan, o, g, b, m) {
  return { rank, team: takim, points: puan, goalsDiff: 0, all: { played: o, win: g, draw: b, lose: m, goals: { for: 0, against: 0 } } };
}
export const tablo = (fbRank = 2) => {
  const adlar = [['Galatasaray', 645], ['Fenerbahce', 611], ['Besiktas', 549], ['Trabzonspor', 998], ['Istanbul Basaksehir', 3563], ['Samsunspor', 3603]];
  const puan = [38, 36, 30, 28, 25, 21];
  const rows = adlar.map(([n, id], i) => satir(i + 1, { id, name: n }, puan[i], 15, 11 - i, 5, 2 + i));
  if (fbRank !== 2) { const x = rows.splice(1, 1)[0]; rows.splice(fbRank - 1, 0, x); rows.forEach((r, i) => { r.rank = i + 1; r.points = puan[i]; }); }
  return [{ league: { id: 203, name: 'Super Lig', season: 2026, standings: [rows] } }];
};
