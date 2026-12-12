// Claude'un testi: Türkçe karakterler bozulmasın (BOM / çift kodlama) ve flow.json temiz olsun
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const kok = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dosyalar = ['src', 'ekran'].flatMap(d => fs.readdirSync(path.join(kok, d)).map(f => path.join(kok, d, f)))
  .concat([path.join(kok, 'build-flow.mjs'), path.join(kok, 'flow.json')]);
const bozuk = /[ÃÄÅ][\u0080-¿ŒœŠšŸŽžƒˆ˜–—‘-„†-•…‰‹›€™]/;
for (const f of dosyalar) {
  test('kodlama temiz: ' + path.relative(kok, f), () => {
    const buf = fs.readFileSync(f);
    assert.notDeepEqual([...buf.subarray(0, 3)], [0xEF, 0xBB, 0xBF], 'BOM olmamalı');
    assert.ok(!bozuk.test(buf.toString('utf8')), 'bozuk Türkçe karakter (çift kodlama) var');
  });
}
