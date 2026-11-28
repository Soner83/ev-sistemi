// Kullanım: node giris.mjs <KullanıcıKodu> <qr.html yolu>
// QR'ı html'e yazar, Smart Life uygulamasıyla okutulmasını 3 dk bekler, oturumu gizli\oturum.json'a kaydeder.
import { writeFileSync } from 'node:fs';
import { CLIENT_ID, LOGIN_HOST, oturumYaz } from './tuya.mjs';

const [code, html] = process.argv.slice(2);
if (!code || !html) { console.log('kullanım: node giris.mjs <kod> <qr.html>'); process.exit(1); }
const q = await (await fetch(`${LOGIN_HOST}/v1.0/m/life/home-assistant/qrcode/tokens?clientid=${CLIENT_ID}&usercode=${encodeURIComponent(code)}&schema=haauthorize`, { method: 'POST' })).json();
if (!q.success) { console.log('QR alınamadı:', q.code, q.msg); process.exit(1); }
const token = q.result.qrcode;
writeFileSync(html, `<!doctype html><meta charset="utf-8"><title>Smart Life QR</title>
<body style="font-family:sans-serif;text-align:center;background:#fff;color:#000"><h2>Smart Life uygulamasıyla okutun</h2>
<p>Uygulama: sağ üst "+" veya tarayıcı simgesi → QR tara</p><div id="q" style="display:inline-block;padding:16px;background:#fff"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
<script>new QRCode(document.getElementById('q'),{text:${JSON.stringify('tuyaSmart--qrLogin?token=' + token)},width:300,height:300});</script></body>`);
console.log('QR hazır, okutulması bekleniyor...');
for (let i = 0; i < 90; i++) {
  await new Promise((r) => setTimeout(r, 2000));
  const r = await (await fetch(`${LOGIN_HOST}/v1.0/m/life/home-assistant/qrcode/tokens/${token}?clientid=${CLIENT_ID}&usercode=${encodeURIComponent(code)}`)).json();
  if (r.success && r.result) {
    const x = r.result;
    oturumYaz({ uid: x.uid, endpoint: x.endpoint, terminal_id: x.terminal_id, access_token: x.access_token, refresh_token: x.refresh_token,
      expire: (x.t || Date.now()) + (x.expire_time || 0) * 1000, user_code: code });
    console.log('GİRİŞ BAŞARILI. endpoint:', x.endpoint);
    process.exit(0);
  }
}
console.log('Süre doldu, QR okutulmadı.');
