// Canlı puan durumu: maç öncesi tabloya, o anki skoru uygular (yalnızca Fenerbahçe maçı).
export function tahminiTablo(temel, mac) {
  const satirlar = (temel || []).map(s => ({ ...s }));
  if (!mac || !['CANLI', 'DEVRE', 'BITTI'].includes(mac.durum)) return satirlar;
  const ev = satirlar.find(s => String(s.takimId) === String(mac.evId));
  const dep = satirlar.find(s => String(s.takimId) === String(mac.depId));
  if (!ev || !dep) return satirlar;
  const a = Number(mac.skorEv) || 0, b = Number(mac.skorDep) || 0;
  const uygula = (s, at, ye) => {
    s.oynanan += 1; s.atilan += at; s.yenilen += ye; s.averaj += at - ye;
    if (at > ye) { s.galibiyet += 1; s.puan += 3; } else if (at === ye) { s.beraberlik += 1; s.puan += 1; } else s.maglubiyet += 1;
    s.canli = true;
  };
  uygula(ev, a, b); uygula(dep, b, a);
  satirlar.sort((x, y) => y.puan - x.puan || y.averaj - x.averaj || y.atilan - x.atilan || x.sira - y.sira);
  satirlar.forEach((s, i) => { s.sira = i + 1; });
  return satirlar;
}
