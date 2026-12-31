import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { build, cleanNumbers, render } from './build.mjs';

const html = await readFile(new URL('./index.html', import.meta.url), 'utf8');
const numbers = { destinations: 700, countries: 39, pointsOfInterest: '11,000+', languages: 45 };

test('nothing in the Studio keeps the built-in page and removes the markers', () => {
  const out = render(html, null, null);
  assert.doesNotMatch(out, /data-(t|c|img|list)=/);
  assert.match(out, /<h1>The world, narrated\.<\/h1>/);
  assert.equal(out.match(/<details/g).length, 6);
});

test('every marked text can be replaced, and an empty one stays', () => {
  const keys = [...html.matchAll(/data-t="([\w.]+)"/g)].map((m) => m[1]);
  assert.ok(new Set(keys).size > 45);
  for (const key of keys) {
    const content = {};
    key.split('.').reduce((o, k, i, all) => (o[k] = i === all.length - 1 ? 'Zebra 9' : {}), content);
    assert.match(render(html, content, null), /Zebra 9/, key);
  }
  assert.match(render(html, { heroTitle: '  ' }, null), /The world, narrated\./);
});

test('text from the Studio cannot add code to the page', () => {
  const bad = '<script>alert(1)</script>" onload="x';
  const out = render(html, { heroTitle: bad, seoText: bad, storyPoints: [bad], questions: [{ question: bad, answer: `${bad} [x](javascript:alert(1)) [y](https://a.b/"onclick="z)` }] }, numbers);
  assert.doesNotMatch(out, /<script>alert/);
  assert.doesNotMatch(out, /href="javascript:/);
  assert.doesNotMatch(out, /"onclick="/);
  assert.match(out, /content="&lt;script&gt;/);
});

test('numbers, $ signs and links', () => {
  assert.equal(cleanNumbers(numbers).languages, '45+');
  const out = render(html, { heroText: 'In {languages} languages for $& and $1', questions: [{ question: 'Q', answer: 'See [this](#hotels)' }] }, numbers);
  assert.match(out, /In <span data-n="languages">45\+<\/span> languages for \$&amp; and \$1/);
  assert.match(out, /See <a href="#hotels">this<\/a>/);
  assert.match(out, /<dd data-n="destinations">700<\/dd>/);
  assert.equal(out.match(/<details/g).length, 1);
});

test('pictures', () => {
  const out = render(html, { screen1: { alt: 'A "new" map' } }, null, { screen1: 'assets/cms/a.webp', globe: 'assets/cms/g.webp', globeSmall: 'assets/cms/s.webp', share: 'assets/cms/p.jpg' });
  assert.match(out, /<img src="assets\/cms\/a\.webp" alt="A &quot;new&quot; map" width="540"/);
  assert.match(out, /srcset="assets\/cms\/s\.webp 600w, assets\/cms\/g\.webp 1000w"/);
  assert.match(out, /og:image" content="https:\/\/voyagen\.ai\/assets\/cms\/p\.jpg"/);
});

test('a failing Studio or a strange picture address stops the build', async (t) => {
  let reply = [503, {}];
  const server = createServer((req, res) => { res.writeHead(reply[0]); res.end(JSON.stringify(reply[1])); }).listen(0);
  const dist = await mkdtemp(path.join(os.tmpdir(), 'voyagen-'));
  t.after(async () => { server.close(); await rm(dist, { recursive: true, force: true }); });
  const source = `http://127.0.0.1:${server.address().port}/`;
  await assert.rejects(build({ source, dist }), /503/);
  reply = [200, { content: { screen1: { picture: 'https://example.com/a.webp' } }, numbers: null }];
  await assert.rejects(build({ source, dist }), /Unexpected picture address/);
  reply = [200, { content: null, numbers }];
  await build({ source, dist });
  assert.ok((await readdir(dist)).includes('privacy.html'));
  assert.ok(!(await readdir(dist)).includes('build.mjs'));
});
