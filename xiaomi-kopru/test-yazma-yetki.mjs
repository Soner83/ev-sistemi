import fs from 'fs'; import vm from 'vm'; import os from 'os'; import path from 'path';
const fl = JSON.parse(fs.readFileSync(new URL('./kopru-flow.json', import.meta.url)));
let ok = 0, bad = 0; const say = (n, c) => { console.log((c ? 'GEÇTİ ' : 'KALDI ') + n); c ? ok++ : bad++; };
// T1: writeJson aynı içeriği tekrar yazmaz, değişince atomik yazar
const fn = (fl.nodes || fl).find(n => n.name === 'oturumu kaydet');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xk-'));
const src = fn.func.replace("const DIR = '/data/xiaomi-kopru';", `const DIR = ${JSON.stringify(dir.split(path.sep).join('/'))};`);
const mk = (ip, body) => {
  const store = {}; const ctx = { fs, http: {}, https: {}, crypto: {}, flow: { get: k => store[k], set: (k, v) => { store[k] = v; } }, global: { get() {}, set() {} }, node: { warn() {}, status() {} }, Buffer, setTimeout, console, JSON, Date, Math, String, Object, Array, Number, RegExp, Promise, URL, URLSearchParams };
  return { ctx, run: () => vm.runInNewContext(`(async()=>{${src}})()`, ctx) , msg: { req: { ip }, payload: body } };
};
const body = { userId: '123', ssecurity: 'abc', serviceToken: 'tok' };
// T2: ev ağı dışı IP reddedilir, dosya yazılmaz
{ const t = mk('8.8.8.8', body); t.ctx.msg = t.msg; const r = await vm.runInNewContext(`(async()=>{ const msg = ctx_msg; ${src} })()`, { ...t.ctx, ctx_msg: t.msg }); say('T2 dış IP 403', r.statusCode === 403 && !fs.existsSync(dir + '/oturum.json')); }
// T3: ev ağı IP kabul, dosya yazılır
{ const t = mk('::ffff:192.168.1.50', body); const r = await vm.runInNewContext(`(async()=>{ const msg = ctx_msg; ${src} })()`, { ...t.ctx, ctx_msg: t.msg }); say('T3 ev IP 200', r.statusCode === 200 && fs.existsSync(dir + '/oturum.json') && !fs.existsSync(dir + '/oturum.json.tmp')); }
// T1: aynı içerik tekrar → dosya değişmez (mtime)
{ const f = dir + '/oturum.json'; const m1 = fs.statSync(f).mtimeMs; await new Promise(r => setTimeout(r, 30)); const t = mk('192.168.1.50', body); await vm.runInNewContext(`(async()=>{ const msg = ctx_msg; ${src} })()`, { ...t.ctx, ctx_msg: t.msg }); say('T1 aynı içerik yazılmadı', fs.statSync(f).mtimeMs === m1);
  await new Promise(r => setTimeout(r, 30)); const t2 = mk('192.168.1.50', { ...body, serviceToken: 'tok2' }); await vm.runInNewContext(`(async()=>{ const msg = ctx_msg; ${src} })()`, { ...t2.ctx, ctx_msg: t2.msg }); say('T1b değişince yazıldı', JSON.parse(fs.readFileSync(f)).serviceToken === 'tok2'); }
console.log(`${ok} geçti, ${bad} kaldı`); process.exit(bad ? 1 : 0);
