// Puts the texts and pictures from the Infogent Studio into the page and writes the site to dist/.
// Anything left empty in the Studio keeps the text or picture in index.html.
// If the Studio cannot be read the build stops, so the version that is already online stays online.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const SOURCE = process.env.VOYAGEN_CONTENT_URL || 'https://www.infogent.ai/voyagen/content';
const FILES = ['index.html', 'get.html', 'privacy.html', '404.html', 'favicon.ico', 'robots.txt', 'site.webmanifest', 'sitemap.xml', 'assets'];
const PICTURE_HOST = 'cdn.sanity.io';
const MAX_PICTURE = 5 * 1024 * 1024;

const isText = (v) => typeof v === 'string' && v.trim() !== '';
const tidy = (v) => v.replace(/\s+/g, ' ').trim();
const escape = (v) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const get = (content, key) => key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), content);

export function cleanNumbers(raw) {
  const out = {};
  for (const key of ['destinations', 'countries', 'languages']) if (Number(raw?.[key]) > 0) out[key] = String(raw[key]);
  if (isText(raw?.pointsOfInterest)) out.pointsOfInterest = tidy(raw.pointsOfInterest);
  // The Studio sends a plain number; the app speaks at least that many languages.
  if (out.languages && typeof raw.languages === 'number') out.languages += '+';
  return out;
}

const plain = (value, numbers) => escape(tidy(value)).replace(/\{(\w+)\}/g, (all, key) => (numbers[key] ? escape(numbers[key]) : all));
const rich = (value, numbers) => escape(tidy(value)).replace(/\{(\w+)\}/g, (all, key) => (numbers[key] ? `<span data-n="${key}">${escape(numbers[key])}</span>` : all));
const linked = (value, numbers) =>
  rich(value, numbers).replace(/\[([^\]]+)\]\(((?:https:\/\/|mailto:|#)[^)\s]+)\)/g, (all, words, target) =>
    `<a href="${target}"${target.startsWith('https:') ? ' rel="noopener"' : ''}>${words}</a>`);

const setAttr = (tag, name, value) => {
  const attr = new RegExp(`(\\s${name}=")[^"]*(")`);
  return attr.test(tag) ? tag.replace(attr, (all, a, b) => a + value + b) : tag;
};

/** pictures: { screen1: 'assets/cms/…', globe: '…', globeSmall: '…' } */
export function render(html, content, rawNumbers, pictures = {}) {
  const numbers = { destinations: '693', countries: '38', pointsOfInterest: '10,000+', languages: '40+', ...cleanNumbers(rawNumbers) };
  const text = (key) => { const v = get(content, key); return isText(v) ? v : null; };

  html = html.replace(/(<(\w+)\b[^>]*?)\sdata-t="([\w.]+)"([^>]*>)([\s\S]*?)(<\/\2>)/g, (all, open, tag, key, rest, inner, close) => {
    const value = text(key);
    return open + rest + (value === null ? inner : tag === 'title' ? plain(value, numbers) : rich(value, numbers)) + close;
  });

  html = html.replace(/<meta data-c="([\w.]+)"[^>]*>/g, (tag, key) => {
    tag = tag.replace(/ data-c="[^"]*"/, '');
    if (key === 'share.picture') return pictures.share ? setAttr(tag, 'content', `https://voyagen.ai/${pictures.share}`) : tag;
    if (key === 'share.alt' && !pictures.share) return tag;
    const value = text(key);
    return value === null ? tag : setAttr(tag, 'content', plain(value, numbers));
  });

  html = html.replace(/<img data-img="(\w+)"[^>]*>/g, (tag, key) => {
    tag = tag.replace(/ data-img="[^"]*"/, '');
    if (!pictures[key]) return tag;
    const alt = text(`${key}.alt`);
    tag = setAttr(tag, 'src', pictures[key]);
    if (key === 'globe') tag = setAttr(tag, 'srcset', `${pictures.globeSmall} 600w, ${pictures.globe} 1000w`);
    return setAttr(tag, 'alt', alt === null ? '' : plain(alt, numbers));
  });

  const list = (key, items) => {
    html = html.replace(new RegExp(`(<(\\w+)[^>]*?)\\sdata-list="${key}"([^>]*>)([\\s\\S]*?)(\\n\\s*</\\2>)`), (all, open, tag, rest, inner, close) => open + rest + (items.length ? `\n${items.join('\n')}` : inner) + close);
  };
  list('storyPoints', (content?.storyPoints ?? []).filter(isText).slice(0, 5).map((p) => `        <li>${rich(p, numbers)}</li>`));
  list('questions', (content?.questions ?? []).filter((q) => isText(q?.question) && isText(q?.answer)).slice(0, 12).map((q, i) =>
    `      <details${i ? '' : ' open'}><summary>${rich(q.question, numbers)}</summary><p>${linked(q.answer, numbers)}</p></details>`));

  // The counters and the numbers inside built-in texts.
  html = html.replace(/(<(\w+) data-n="(\w+)">)[^<]*(<\/\2>)/g, (all, open, tag, key, close) => (numbers[key] ? open + escape(numbers[key]) + close : all));
  return html;
}

async function read(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res;
}

async function savePicture(name, url, dist) {
  const { hostname, protocol } = new URL(url);
  if (protocol !== 'https:' || hostname !== PICTURE_HOST) throw new Error(`Unexpected picture address for ${name}`);
  const res = await read(url);
  const type = { 'image/webp': 'webp', 'image/jpeg': 'jpg' }[res.headers.get('content-type')?.split(';')[0]];
  if (!type) throw new Error(`Unexpected file type for ${name}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (!data.length || data.length > MAX_PICTURE) throw new Error(`Unexpected file size for ${name}`);
  const file = `assets/cms/${name}-${createHash('sha256').update(data).digest('hex').slice(0, 10)}.${type}`;
  await mkdir(path.join(dist, 'assets/cms'), { recursive: true });
  await writeFile(path.join(dist, file), data);
  return file;
}

export async function build({ source = SOURCE, dist = path.join(ROOT, 'dist') } = {}) {
  const { content, numbers } = await (await read(source)).json();
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  for (const file of FILES) await cp(path.join(ROOT, file), path.join(dist, file), { recursive: true });

  const wanted = ['globe', 'screen1', 'screen2', 'screen3', 'screen4', 'story', 'share']
    .filter((name) => isText(content?.[name]?.picture)).map((name) => [name, content[name].picture]);
  const globe = wanted.find(([name]) => name === 'globe');
  if (globe) {
    const small = new URL(globe[1]);
    small.searchParams.set('w', '600'); small.searchParams.set('h', '600');
    wanted.push(['globeSmall', small.href]);
  }
  const pictures = Object.fromEntries(await Promise.all(wanted.map(async ([name, url]) => [name, await savePicture(name, url, dist)])));
  await writeFile(path.join(dist, 'index.html'), render(await readFile(path.join(ROOT, 'index.html'), 'utf8'), content, numbers, pictures));
  console.log(`Built with ${content ? 'the Studio texts' : 'the built-in texts (nothing published in the Studio yet)'} and ${Object.keys(pictures).length} Studio pictures.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await build();
