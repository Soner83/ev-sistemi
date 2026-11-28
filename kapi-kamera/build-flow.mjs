// Kapı Kamerası sekmesi: /kapi sayfası + go2rtc HLS vekili (src=kapi, ust_kat, yatak_odasi, cocuk_odasi; 2026-11-28 SONER SMART TV için genişletildi).
// Kullanım: node build-flow.mjs  → flow.json (POST /flow ile yeni sekme, PUT /flow/<id> ile güncelleme)
import fs from 'node:fs';
const html = fs.readFileSync(new URL('./kapi.html', import.meta.url), 'utf8');
const Z = 'f2fb92d63f9422f0';
const n = (id, o) => ({ id: 'kk' + id, z: Z, ...o });

const proxyFn = `
const yol = (msg.req.params && msg.req.params[0]) || '';
const q = msg.req.url.includes('?') ? msg.req.url.slice(msg.req.url.indexOf('?') + 1) : '';
const ok = /^stream\\.m3u8$/.test(yol) ? /(^|&)src=(kapi|ust_kat|yatak_odasi|cocuk_odasi)(_hd)?(&|$)/.test(q)
         : /^hls\\/[a-z0-9_.]+$/i.test(yol);
if (!ok) { msg.statusCode = 403; msg.payload = 'yasak'; return [null, msg]; }
msg.url = 'http://127.0.0.1:1984/api/' + yol + (q ? '?' + q : '');
delete msg.headers; delete msg.payload;
return [msg, null];`;

const yanitFn = `
const ct = (msg.headers && msg.headers['content-type']) || 'application/octet-stream';
msg.headers = { 'content-type': ct, 'cache-control': 'no-store' };
return msg;`;

const flow = {
  id: Z, label: 'Kapı Kamerası', info: 'iHost Cast için sürekli açık kapı kamerası. Kaynak: kapi-kamera\\\\',
  nodes: [
    n('in1', { type: 'http in', name: 'GET /kapi', url: '/kapi', method: 'get', x: 140, y: 60, wires: [['kktpl']] }),
    n('tpl', { type: 'template', name: 'kapi.html', field: 'payload', fieldType: 'msg', format: 'html', syntax: 'plain', template: html, output: 'str', x: 330, y: 60, wires: [['kkhdr']] }),
    n('hdr', { type: 'change', name: 'html başlık', rules: [{ t: 'set', p: 'headers', pt: 'msg', to: '{"content-type":"text/html; charset=utf-8","cache-control":"no-store"}', tot: 'json' }], x: 510, y: 60, wires: [['kkout']] }),
    n('in2', { type: 'http in', name: 'GET /kapi/api/*', url: '/kapi/api/*', method: 'get', x: 150, y: 140, wires: [['kkfn1']] }),
    n('fn1', { type: 'function', name: 'izin + adres', func: proxyFn, outputs: 2, x: 350, y: 140, wires: [['kkreq'], ['kkout']] }),
    n('req', { type: 'http request', name: 'go2rtc (yerel)', method: 'GET', ret: 'bin', paytoqs: 'ignore', url: '', tls: '', persist: false, x: 550, y: 120, wires: [['kkfn2']] }),
    n('fn2', { type: 'function', name: 'yanıt başlığı', func: yanitFn, outputs: 1, x: 740, y: 120, wires: [['kkout']] }),
    n('out', { type: 'http response', name: '', statusCode: '', headers: {}, x: 920, y: 100, wires: [] }),
  ],
};
fs.writeFileSync(new URL('./flow.json', import.meta.url), JSON.stringify(flow, null, 1));
console.log('flow.json yazıldı, düğüm:', flow.nodes.length);

