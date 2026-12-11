// Sahte iHost yanıtı (gerçek cihaz/anahtar yok). cevir() girdisi biçiminde.
const cihaz = (seri, name, cat, state, ekstra = {}) => ({ serial_number: seri, name, display_category: cat, state, capabilities: [], online: true, ...ekstra });
export const LISTE = [
  cihaz('L1', '💡 OTURMA O. LAMBA', 'light', { power: { powerState: 'on' }, brightness: { brightness: 60 } }, { capabilities: [{ capability: 'power' }, { capability: 'brightness' }] }),
  cihaz('L2', '💡 YEMEK ODASI AVİZE', 'light', { power: { powerState: 'off' } }, { capabilities: [{ capability: 'power' }] }),
  cihaz('L3', '💡 ÇOCUK ODASI LAMBA', 'light', { power: { powerState: 'on' } }, { capabilities: [{ capability: 'power' }], online: false }),
  cihaz('S1', 'OTURMA ODASI SICAKLIK', 'temperatureAndHumiditySensor', { temperature: { temperature: 22.4 }, humidity: { humidity: 48 } }),
  cihaz('S2', 'YATAK ODASI SICAKLIK', 'temperatureAndHumiditySensor', { temperature: { temperature: 19.5 }, humidity: { humidity: 55 } }),
  cihaz('K1', 'KAPI KAMERASI', 'camera', {}),
  cihaz('P1', '🔌 MUTFAK PRİZ', 'plug', { power: { powerState: 'on' } }, { capabilities: [{ capability: 'power' }] }),
  cihaz('S3', 'ODA SICAKLIĞI', 'temperatureAndHumiditySensor', { temperature: { temperature: 22.5 } }),
  cihaz('L4', '💡 HOL', 'light', { power: { powerState: 'on' } }, { capabilities: [{ capability: 'power' }] }),
  cihaz('P2', 'ÜST KAT KAMERA', 'plug', { power: { powerState: 'on' } }, { capabilities: [{ capability: 'power' }] }),
  cihaz('W1', 'ÜST KAT SÜPÜRGE', 'switch', { power: { powerState: 'on' } }, { capabilities: [{ capability: 'power' }] }),
  cihaz('C1', 'PERDE 1', 'curtain', { percentage: { percentage: 40 } }),
  cihaz('P3', 'TABLET ŞARJİ', 'plug', { power: { powerState: 'on' } }, { capabilities: [{ capability: 'power' }] }),
  cihaz('B1', 'Köprü', 'bridge', {}),
];
export const YANIT = { error: 0, data: { device_list: LISTE } };
