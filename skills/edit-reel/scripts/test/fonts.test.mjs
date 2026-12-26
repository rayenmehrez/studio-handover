import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../lib/build.mjs';
import { collect } from '../lib/fonts.mjs';
import { execFileSync } from 'node:child_process';

const kit = dirname(dirname(fileURLToPath(import.meta.url)));
const words = ['هذا', 'فيديو'].map((text, i) => ({ id: `w${i}`, text, start: i * 0.4, end: i * 0.4 + 0.35 }));
// Stand-in files: only the names matter here, so no real Thmanyah file is needed.
const installed = (...names) => {
  const dir = mkdtempSync(join(tmpdir(), 'fonts-'));
  mkdirSync(join(dir, 'Thmanyah'));
  for (const n of names) writeFileSync(join(dir, 'Thmanyah', n), 'x');
  return dir;
};
const all = () => installed('thmanyahserifdisplay-Bold.otf', 'Thmanyah Serif Display Regular.otf', 'thmanyahsans-Regular.otf', 'thmanyahsans-Bold.otf', 'thmanyahseriftext-Bold.otf');
const make = (name, language, fontDirs, brand = {}, say = words) => {
  const out = mkdtempSync(join(tmpdir(), 'page-')), styleDir = join(kit, 'styles', name);
  const made = build({ dir: out, out, words: say, cuts: [], duration: 3, styleDir, kit, fontDirs, style: JSON.parse(readFileSync(join(styleDir, 'style.json'), 'utf8')),
    brand: { colors: {}, handle: '', logo: '', ...brand }, edit: { language, focus: { x: 0.5, y: 0.5 }, title: { text: '' }, keywords: [], cards: [] } });
  return { out, made, html: readFileSync(join(out, 'index.html'), 'utf8') };
};

test('Arabic uses Thmanyah from this computer: Serif Display for titles, Sans for captions', () => {
  const { html, out, made } = make('two-tone', 'ar', [all()]);
  assert.match(html, /--head:"Thmanyah Serif Display",.*--body:"Thmanyah Sans",/);
  assert.match(html, /font-family:"Thmanyah Serif Display";font-weight:700/);
  assert.ok(existsSync(join(out, 'assets/thmanyahserifdisplay-Bold.otf')));
  assert.doesNotMatch(html, /seriftext/);
  assert.equal(made.arabicFont, 'Thmanyah');
});

test('Rose Script keeps its captions in the plain voice', () => {
  assert.match(make('rose-script', 'ar', [all()]).html, /--head:"Thmanyah Sans",.*--body:"Thmanyah Serif Display",/);
});

test('without Thmanyah, or with only half of it, the free font of the style is used', () => {
  for (const dir of [installed(), installed('thmanyahsans-Bold.otf'), '/no/such/folder']) {
    const { html, made } = make('paper-lab', 'ar', [dir]);
    assert.match(html, /--head:"Cairo"/);
    assert.equal(made.arabicFont, 'Cairo');
  }
});

test('a brand font wins over Thmanyah, and English never uses it', () => {
  assert.match(make('two-tone', 'ar', [all()], { fonts: { title: 'Marhey' } }).html, /--head:"Marhey","Thmanyah Serif Display"/);
  assert.doesNotMatch(make('two-tone', 'en', [all()]).html, /Thmanyah/);
});

test('a Thmanyah download is found in Downloads, zipped or not, and other files are left alone', () => {
  const down = mkdtempSync(join(tmpdir(), 'down-')), dest = join(mkdtempSync(join(tmpdir(), 'dest-')), 'fonts');
  mkdirSync(join(down, 'Thmanyah fonts'));
  writeFileSync(join(down, 'Thmanyah fonts', 'thmanyah-sans-Bold.otf'), 'x');
  writeFileSync(join(down, 'private.pdf'), 'x');
  writeFileSync(join(down, 'Other-Bold.otf'), 'x');
  assert.equal(collect(down, dest), null, 'the display family is still missing');
  const z = mkdtempSync(join(tmpdir(), 'zip-'));
  writeFileSync(join(z, 'thmanyah-serif-display-Bold.otf'), 'x');
  execFileSync('zip', ['-qj', join(down, 'thmanyah (1).zip'), join(z, 'thmanyah-serif-display-Bold.otf')]);
  assert.ok(collect(down, dest));
  assert.deepEqual(readdirSync(dest).sort(), ['thmanyah-sans-Bold.otf', 'thmanyah-serif-display-Bold.otf']);
});

test('an empty or missing Downloads folder is not an error', () =>
  assert.equal(collect('/no/such/folder', join(tmpdir(), 'none-' + process.pid)), null));

const line = (...texts) => texts.map((text, i) => ({ id: `w${i}`, text, start: i * 0.3, end: i * 0.3 + 0.28 }));
const plain = (html) => html.slice(html.indexOf('<div class="cap"')).match(/<p[^>]*>(.*?)<\/p>/s)[1].replace(/<(?!\/?bdi)[^>]+>/g, '');

test('Latin words that follow each other inside Arabic stay in left to right order', () => {
  assert.equal(plain(make('rose-script', 'ar', [], {}, line('جرّب', 'Claude', 'Code')).html), 'جرّب <bdi dir="ltr">Claude Code</bdi>');
  assert.equal(plain(make('rose-script', 'ar', [], {}, line('مع', 'GPT', '5؟')).html), 'مع GPT 5؟');
  assert.equal(plain(make('rose-script', 'ar', [], {}, line('مع', 'Claude', 'Code؟')).html), 'مع <bdi dir="ltr">Claude Code</bdi>؟');
  assert.equal(plain(make('rose-script', 'ar', [], {}, line('عندي', '3', 'Reels')).html), 'عندي 3 Reels');
  assert.doesNotMatch(make('rose-script', 'en', [], {}, line('Try', 'Claude', 'Code')).html, /<bdi/);
});

test('Latin words inside Arabic use the Arabic font, also without Thmanyah', () => {
  for (const s of readdirSync(join(kit, 'styles'), { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const { fonts } = JSON.parse(readFileSync(join(kit, 'styles', s.name, 'style.json'), 'utf8'));
    for (const f of fonts.arabic) assert.ok(f.files.some((x) => x.path.includes('-latin-') && x.range.includes('U+0000-00FF')), `${s.name}: ${f.family}`);
  }
});
