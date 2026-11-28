// cosa-ihost-bridge.mjs
// Cosa V5 termostat  <->  Sonoff iHost (Open API V1, üçüncü taraf cihaz)
// Gereken: Node.js 18 veya üstü. Ek paket kurulumu YOK.
//
// KOMUTLAR (sırayla, her biri ayrı bir adım):
//   node cosa-ihost-bridge.mjs dry-run    -> Sadece Cosa'ya girer, verileri okur. iHost'a DOKUNMAZ.
//   node cosa-ihost-bridge.mjs get-token  -> iHost'tan API izni (token) alır. iHost'ta onay butonu gerekir.
//   node cosa-ihost-bridge.mjs register   -> 3 cihazı iHost'a ekler (sıcaklık, kombi durumu, ısıtma modu).
//   node cosa-ihost-bridge.mjs run        -> Köprüyü çalıştırır (okuma + iHost'a bildirme).
//   node cosa-ihost-bridge.mjs check      -> iHost'taki Cosa cihazlarının kayıtlı değerlerini gösterir (sadece okur).
//
// Şifre/e-posta KOD İÇİNE YAZILMAZ; ortam değişkeninden okunur:
//   COSA_EMAIL, COSA_PASSWORD, IHOST_IP
// İsteğe bağlı: BRIDGE_IP, BRIDGE_PORT (varsayılan 8765), COSA_HOME_ID, ALLOW_CONTROL=1

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';

const COSA_BASE = 'https://kiwi.cosa.com.tr/api';
const POLL_MS = 15_000; // Cosa'yı 15 sn'de bir oku (2026-11-25: kombi durumu çabuk görünsün diye 60 -> 15)
const STATE_FILE = new URL('./ihost-state.json', import.meta.url);

const env = process.env;
const ALLOW_CONTROL = env.ALLOW_CONTROL === '1'; // Varsayılan: kontrol KAPALI (sadece okuma)
const PORT = Number(env.BRIDGE_PORT || 8765);

function need(name) {
  if (!env[name]) {
    console.error(`HATA: ${name} ortam değişkeni ayarlı değil.`);
    process.exit(1);
  }
  return env[name];
}

function lanIp() {
  if (env.BRIDGE_IP) return env.BRIDGE_IP;
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list ?? []) {
      if (n.family === 'IPv4' && !n.internal) return n.address;
    }
  }
  return '127.0.0.1';
}

const uuid = () => crypto.randomUUID();
const loadState = () => {
  try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return {}; }
};
const saveState = (s) => fs.writeFileSync(STATE_FILE, JSON.stringify(s, null, 2));

// ---------------------------------------------------------------- COSA
let cosaToken = null;

async function cosaLogin() {
  const r = await fetch(`${COSA_BASE}/users/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email: need('COSA_EMAIL'), password: need('COSA_PASSWORD') }),
  });
  if (!r.ok) throw new Error(`Cosa giriş başarısız (HTTP ${r.status})`);
  const j = await r.json();
  if (!j.authToken) throw new Error('Cosa giriş cevabında authToken yok');
  cosaToken = j.authToken;
}

async function cosa(path, { method = 'POST', body } = {}) {
  const call = () =>
    fetch(`${COSA_BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', authToken: cosaToken ?? '' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  if (!cosaToken) await cosaLogin();
  // Cosa hata durumunda da HTTP 200 + {ok:0, code:...} döndürebiliyor (giriş testinde böyle görüldü)
  const bad = (x) => !x || x.ok === 0;
  const parse = async (resp) => (resp.ok ? resp.json().catch(() => null) : null);
  let r = await call();
  let j = await parse(r);
  if (r.status === 401 || r.status === 403 || bad(j)) {
    await cosaLogin();
    r = await call();
    j = await parse(r);
  }
  if (!r.ok) throw new Error(`Cosa ${path} hata (HTTP ${r.status})`);
  if (bad(j)) throw new Error(`Cosa ${path} geçersiz cevap (code ${j?.code ?? '?'})`);
  return j;
}

async function cosaHomeId() {
  if (env.COSA_HOME_ID) return env.COSA_HOME_ID;
  const j = await cosa('/endpoints/getEndpoints', { method: 'GET' });
  const list = j.endpoints ?? [];
  if (list.length === 0) throw new Error('Cosa hesabında cihaz bulunamadı');
  if (list.length > 1) {
    console.log('Birden fazla cihaz var, COSA_HOME_ID ayarlayın:', list);
    throw new Error('Birden fazla Cosa cihazı');
  }
  return list[0].id;
}

const cosaRead = async (id) => {
  const j = await cosa('/endpoints/getEndpoint', { body: { endpoint: id } });
  if (!j.endpoint) throw new Error('Cosa cevabında cihaz bilgisi (endpoint) yok');
  return j.endpoint;
};

// Isıtma modu: on = 'home' (manuel), off = 'frozen' (donma koruma). homebridge-cosa ile aynı çağrı.
const cosaSetMode = (id, on) =>
  cosa('/endpoints/setMode', { body: { endpoint: id, mode: 'manual', option: on ? 'home' : 'frozen' } });

// ---------------------------------------------------------------- iHOST
const IHOST = () => `http://${need('IHOST_IP')}/open-api/v1/rest`;

async function ihost(path, { method = 'GET', body, token } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`${IHOST()}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return r.json();
}

function thirdPartyEvent(token, name, endpoint, payload) {
  return ihost('/thirdparty/event', {
    method: 'POST',
    token,
    body: { event: { header: { name, message_id: uuid(), version: '1' }, ...(endpoint ? { endpoint } : {}), payload } },
  });
}

// Cosa verisi -> iHost durumları
function buildStates(home) {
  const temp = { temperature: { temperature: Math.round(home.temperature * 10) / 10 } };
  if (typeof home.humidity === 'number') temp.humidity = { humidity: Math.round(home.humidity) };
  return {
    temp,
    boiler: { detect: { detected: home.combiState === 'on' } },
    // Cosa'nın "option" alanı 'frozen' ise donma koruma = kapalı, değilse açık sayıyoruz
    mode: { power: { powerState: home.option === 'frozen' ? 'off' : 'on' } },
  };
}

function deviceDefs(homeId, home, webhook) {
  const s = buildStates(home);
  const base = { manufacturer: 'Cosa', model: 'C5CTU-5V-AC', firmware_version: '3.4.0', service_address: webhook };
  return [
    { key: 'temp', third_serial_number: `cosa-${homeId}-temp`, name: 'Cosa Oda Sıcaklığı ve Nem',
      display_category: 'temperatureAndHumiditySensor',
      capabilities: [{ capability: 'temperature', permission: 'read' }, { capability: 'humidity', permission: 'read' }],
      state: s.temp, ...base },
    { key: 'boiler', third_serial_number: `cosa-${homeId}-boiler`, name: 'Cosa Kombi Çalışıyor',
      display_category: 'sensor', capabilities: [{ capability: 'detect', permission: 'read' }], state: s.boiler, ...base },
    { key: 'mode', third_serial_number: `cosa-${homeId}-mode`, name: 'Cosa Isıtma Modu',
      display_category: 'switch', capabilities: [{ capability: 'power', permission: 'readWrite' }], state: s.mode, ...base },
  ];
}

const reportFailed = (j) => {
  const b = j?.event ?? j;
  return (typeof j?.error === 'number' && j.error !== 0) || b?.header?.name === 'ErrorResponse' || !j;
};

// ---------------------------------------------------------------- KOMUTLAR
const cmd = process.argv[2];

if (cmd === 'dry-run') {
  const id = await cosaHomeId();
  const home = await cosaRead(id);
  console.log('Cosa giriş OK. Cihaz cevabı (ham):');
  console.log(JSON.stringify(home, null, 2));
  console.log('iHost\'a hiçbir şey gönderilmedi.');
  process.exit(0);
}

if (cmd === 'get-token') {
  console.log('iHost web arayüzünde (http://' + need('IHOST_IP') + ') açılan izin penceresinde onay butonuna basın. 5 dk bekliyorum...');
  const until = Date.now() + 5 * 60_000;
  while (Date.now() < until) {
    const j = await ihost('/bridge/access_token');
    if (j.error === 0 && j.data?.token) {
      const st = loadState();
      st.token = j.data.token;
      saveState(st);
      console.log('Token alındı ve ihost-state.json dosyasına kaydedildi. Bu dosyayı kimseyle paylaşmayın.');
      process.exit(0);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  console.error('Süre doldu, onay gelmedi.');
  process.exit(1);
}

if (cmd === 'register') {
  const st = loadState();
  if (!st.token) { console.error('Önce get-token çalıştırın.'); process.exit(1); }
  const id = await cosaHomeId();
  const home = await cosaRead(id);
  const webhook = `http://${lanIp()}:${PORT}/webhook`;
  st.homeId = id;
  st.serials = st.serials ?? {};
  for (const d of deviceDefs(id, home, webhook)) {
    if (st.serials[d.key]) { console.log(`${d.name}: zaten kayıtlı, atlandı.`); continue; }
    const { key, ...endpoint } = d;
    // Her cihaz ayrı istekle eklenir; biri reddedilirse diğerleri etkilenmesin.
    const j = await thirdPartyEvent(st.token, 'DiscoveryRequest', null, { endpoints: [endpoint] });
    const body = j.event ?? j;
    const sn = body?.payload?.endpoints?.[0]?.serial_number;
    if (sn) { st.serials[key] = sn; saveState(st); console.log(`${d.name}: eklendi.`); }
    else console.log(`${d.name}: eklenemedi. iHost cevabı:`, JSON.stringify(j));
  }
  process.exit(0);
}

if (cmd === 'check') {
  const st = loadState();
  if (!st.token) { console.error('Önce get-token çalıştırın.'); process.exit(1); }
  const j = await ihost('/devices', { token: st.token });
  const list = j?.data?.device_list ?? [];
  for (const d of list.filter((x) => String(x.name).startsWith('Cosa'))) {
    console.log(d.name);
    console.log(JSON.stringify(d.state));
  }
  process.exit(0);
}

if (cmd === 'run') {
  const st = loadState();
  if (!st.token || !st.serials) { console.error('Önce get-token ve register çalıştırın.'); process.exit(1); }
  const id = st.homeId;
  let last = '';
  let verbose = true; // ilk güncellemede iHost'un ham cevabını göster

  let lastHome = null; // Termostat kartı (Node-RED /panel/termostat) için son okunan Cosa durumu
  async function tick() {
    try {
      const home = await cosaRead(id);
      lastHome = home;
      const s = buildStates(home);
      const snap = JSON.stringify(s);
      if (snap !== last) { // Aynı durumu tekrar tekrar göndermiyoruz (sahne tetiklemesin)
        let allOk = true;
        for (const key of ['temp', 'boiler', 'mode']) {
          const j = await thirdPartyEvent(st.token, 'DeviceStatesChangeReport', { serial_number: st.serials[key], third_serial_number: 'cosa-' + id + '-' + key }, { state: s[key] });
          const failed = reportFailed(j);
          if (failed) allOk = false;
          if (failed || verbose) console.log(`  ${key} için iHost cevabı:`, JSON.stringify(j));
        }
        verbose = false;
        if (allOk) {
          last = snap;
          console.log(new Date().toLocaleTimeString('tr-TR'), 'iHost güncellemeyi kabul etti:', snap);
        } else {
          console.log(new Date().toLocaleTimeString('tr-TR'), 'iHost güncellemeyi KABUL ETMEDİ, 15 sn sonra tekrar denenecek.');
        }
      }
    } catch (e) {
      console.error('Okuma hatası:', e.message);
    }
  }

  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', async () => {
      const reply = (name, payload = {}, mid = uuid()) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ event: { header: { name, message_id: mid, version: '1' }, payload } }));
      };
      // --- Termostat uç noktası (2026-11-25): sadece aynı makineden (Node-RED) erişilir
      if (req.url === '/termostat' || req.url === '/termostat/hedef') {
        const ra = String(req.socket.remoteAddress || '').replace('::ffff:', '');
        const json = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
        if (!['127.0.0.1', '192.168.1.112'].includes(ra)) return json(403, { hata: 'izin yok' });
        const ozet = (h) => h && ({
          sicaklik: h.temperature, nem: h.humidity, hedef: h.targetTemperature, secenek: h.option, mod: h.mode,
          kombi: h.combiState === 'on', dereceler: { home: h.homeTemperature, away: h.awayTemperature, sleep: h.sleepTemperature, custom: h.customTemperature },
        });
        try {
          if (req.method === 'GET' && req.url === '/termostat') {
            if (!lastHome) lastHome = await cosaRead(id);
            return json(200, { ok: true, kontrol: ALLOW_CONTROL, ...ozet(lastHome) });
          }
          if (req.method === 'POST' && req.url === '/termostat/hedef') {
            if (!ALLOW_CONTROL) return json(403, { hata: 'kontrol kapalı (ALLOW_CONTROL)' });
            const v = Number(JSON.parse(raw || '{}').hedef);
            if (!Number.isFinite(v) || v < 5 || v > 32) return json(400, { hata: 'derece 5-32 arası olmalı' });
            const hedef = Math.round(v * 10) / 10;
            const cur = await cosaRead(id);
            const opt = cur.option;
            if (!['home', 'away', 'sleep', 'custom'].includes(opt)) return json(409, { hata: 'ısıtma kapalı (donma koruma), önce ısıtmayı açın' });
            // Diğer modların dereceleri korunur, sadece etkin modun derecesi değişir
            const t = { home: cur.homeTemperature, away: cur.awayTemperature, sleep: cur.sleepTemperature, custom: cur.customTemperature };
            if (Object.values(t).some((x) => typeof x !== 'number')) return json(500, { hata: 'Cosa mevcut dereceleri vermedi' });
            t[opt] = hedef;
            await cosa('/endpoints/setTargetTemperatures', { body: { endpoint: id, targetTemperatures: t } });
            console.log(new Date().toLocaleTimeString('tr-TR'), `Termostat: ${opt} derecesi ${cur.targetTemperature} -> ${hedef}`);
            // Ayar kaydedildi; geri okuma "code 100" ile düşerse (Homebridge eklentisiyle oturum çakışması) hata verme
            try { lastHome = await cosaRead(id); }
            catch (e) { console.log('Termostat: geri okuma olmadı, beklenen değer gösteriliyor:', e.message); lastHome = { ...cur, targetTemperature: hedef, [opt + 'Temperature']: hedef }; }
            last = '';
            tick();
            return json(200, { ok: true, kontrol: ALLOW_CONTROL, ...ozet(lastHome) });
          }
          return json(404, { hata: 'yok' });
        } catch (e) {
          console.error('Termostat hatası:', e.message);
          return json(502, { hata: e.message });
        }
      }
      try {
        const d = JSON.parse(raw).directive;
        const mid = d?.header?.message_id;
        const tsn = d?.endpoint?.third_serial_number;
        const p = d?.payload?.state?.power?.powerState;
        if (tsn !== `cosa-${id}-mode` || !p) return reply('ErrorResponse', { type: 'INVALID_DIRECTIVE' }, mid);
        if (!ALLOW_CONTROL) {
          console.log('Kontrol komutu geldi ama ALLOW_CONTROL=1 değil, reddedildi.');
          return reply('ErrorResponse', { type: 'NOT_SUPPORTED_IN_CURRENT_MODE' }, mid);
        }
        const cur = await cosaRead(id);
        const curOn = cur.option !== 'frozen';
        const want = p === 'toggle' ? !curOn : p === 'on';
        reply('UpdateDeviceStatesResponse', {}, mid); // iHost 3 sn içinde cevap bekler, önce cevap veriyoruz
        await cosaSetMode(id, want);
        last = ''; // sonraki tick durumu iHost'a bildirsin
        await tick();
      } catch (e) {
        console.error('Webhook hatası:', e.message);
        if (!res.headersSent) reply('ErrorResponse', { type: 'INTERNAL_ERROR' });
      }
    });
  });

  server.listen(PORT, () => console.log(`Köprü çalışıyor. Webhook: http://${lanIp()}:${PORT}/webhook | Kontrol: ${ALLOW_CONTROL ? 'AÇIK' : 'KAPALI (sadece okuma)'}`));
  await tick();
  setInterval(tick, POLL_MS);
} else if (!['dry-run', 'get-token', 'register', 'check'].includes(cmd)) {
  console.log('Kullanım: node cosa-ihost-bridge.mjs <dry-run | get-token | register | run>');
}
