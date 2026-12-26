import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../lib/build.mjs';

const kit = dirname(dirname(fileURLToPath(import.meta.url)));
const words = ['I', 'post', 'three', 'reels', 'every', 'week'].map((text, i) => ({ id: `w${i}`, text, start: i * 0.4, end: i * 0.4 + 0.35 }));
const page = (name, edit = {}, brand = {}) => {
  const out = mkdtempSync(join(tmpdir(), 'page-')), styleDir = join(kit, 'styles', name);
  const style = JSON.parse(readFileSync(join(styleDir, 'style.json'), 'utf8'));
  build({ dir: out, out, words, cuts: [], duration: 3, style, styleDir, kit, brand: { colors: {}, handle: '', logo: '', ...brand },
    edit: { language: 'en', focus: { x: 0.5, y: 0.5 }, title: { text: '' }, keywords: [], cards: [], ...edit } });
  return readFileSync(join(out, 'index.html'), 'utf8');
};

test('every style builds a page in English and Arabic, and says who it is for', () => {
  for (const s of readdirSync(join(kit, 'styles'), { withFileTypes: true }).filter((d) => d.isDirectory())) {
    for (const language of ['en', 'ar']) assert.match(page(s.name, { language }), /id="footage"/, s.name);
    const meta = JSON.parse(readFileSync(join(kit, 'styles', s.name, 'style.json'), 'utf8'));
    assert.ok(meta.name && meta.for && meta.tips?.length >= 3, `${s.name} needs a name, a purpose and three filming tips`);
  }
});

test('tags and alerts appear on the word they belong to', () => {
  for (const kind of ['tags', 'alert']) {
    const html = page('rose-script', { cards: [{ kind, from: 'w0', items: [{ at: 'w2', text: 'Hooks' }, { at: 'w4', text: 'Covers' }] }] });
    assert.match(html, /data-say="0.8"[^>]*>(<[^>]+>)*Hooks/);
    assert.match(html, /data-say="1.6"[^>]*>(<[^>]+>)*Covers/);
  }
});

test('a number card counts to its value', () => {
  assert.match(page('two-tone', { cards: [{ kind: 'stat', from: 'w0', value: 1200, text: 'followers' }] }), /data-count="1200"/);
});

test('text on a brand colour stays readable when only the accent is given', () => {
  assert.match(page('clean-talk', {}, { colors: { accent: '#1A1040' } }), /--onaccent:#FFFFFF/);
  assert.match(page('clean-talk', {}, { colors: { accent: '#FFE9A8' } }), /--onaccent:#141414/);
});

test('a brand font that comes with the kit is used for titles', () => {
  assert.match(page('clean-talk', {}, { fonts: { title: 'Playfair Display' } }), /--head:"Playfair Display"/);
});

test('every Latin font file covers letters, not only digits', () => {
  for (const s of readdirSync(join(kit, 'styles'), { withFileTypes: true }).filter((d) => d.isDirectory())) {
    const { fonts } = JSON.parse(readFileSync(join(kit, 'styles', s.name, 'style.json'), 'utf8'));
    for (const f of fonts.latin) for (const x of f.files) assert.ok(!x.path.includes('-arabic-') && (!x.range || x.range.includes('U+0000-00FF')), `${s.name}: ${x.path}`);
  }
});
