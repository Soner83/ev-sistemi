import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const html = readFileSync(join(root, 'ekran', 'fb.html'), 'utf8');
const flow = JSON.parse(readFileSync(join(root, 'flow.json'), 'utf8'));

test('ekran tek dosyalidir ve harici kaynak kullanmaz', () => {
  assert.doesNotMatch(html, /https?:\/\//i);
  assert.doesNotMatch(html.replace('<script src="/fb/gol.js"></script>', ''), /<script\b[^>]*\bsrc\s*=/i); // yalnız kendi gol betiğine izin
  assert.doesNotMatch(html, /<link\b[^>]*\bhref\s*=/i);
  for (const route of ['/fb/api/durum', '/fb/api/ayar', '/fb/api/test']) assert.ok(html.includes(route), route);
  assert.match(html, /role=["']switch["']/);
});

test('GET /fb HTML düğümü yerel erişimi denetler ve HTML gömer', () => {
  const node = flow.find(n => n.type === 'function' && n.name === 'GET /fb');
  assert.ok(node, 'GET /fb function node bulunmalı');
  assert.match(node.func, /fbLocal\(msg\)/);
  assert.match(node.func, /text\/html; charset=utf-8/);
  assert.match(node.func, /cache-control/);
  assert.ok(node.func.includes(JSON.stringify(html)), 'derlenmiş HTML işlev gövdesinde bulunmalı');
});

test('dar ekranda tablo ve mac rozeti sigar, takim adlari yedekten duzeltilir', () => {
  assert.ok(html.includes('@media(max-width:520px)'));
  assert.ok(html.includes('th:nth-child(7),td:nth-child(7){display:none}'));
  assert.ok(html.includes('text-overflow:ellipsis'));
  assert.ok(html.includes('white-space:nowrap;min-width:66px'));
  assert.ok(html.includes("fenerbahce:'Fenerbah\\u00e7e'"));
  assert.ok(html.includes('txt(title,takimAdi(rival))'));
});
