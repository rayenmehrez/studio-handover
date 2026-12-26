// Writes the page that gets rendered: footage, captions, title and cards in the chosen style.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { groupCaptions } from './edit.mjs';
import { fontDirs as systemFonts, thmanyah } from './fonts.mjs';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mark = (s) => esc(s).replace(/\*(.+?)\*/g, '<b class="key"><i></i><span>$1</span></b>');

/** Splits caption words into runs. In a right to left line, Latin words that follow each other are one run, read left to right. */
const LATIN = /[A-Za-z\u00C0-\u024F]/, ARABIC = /[\u0621-\u064A\u066E-\u06D3]/, STOP = /[.,:;!?\u2026\u060C\u061B\u061F]+$/;
export function latinRuns(words) {
  const runs = [];
  for (const w of words) {
    const latin = LATIN.test(w.text) && !ARABIC.test(w.text), last = runs.at(-1);
    const joins = last?.latin && !STOP.test(last.words.at(-1).text) && (latin || /^[\d.,%+]+$/.test(w.text));
    if (joins) last.words.push(w); else runs.push({ latin, words: [w] });
  }
  return runs;
}

const light = (hex) => {
  const [r, g, b] = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16));
  return (r * 299 + g * 587 + b * 114) / 255000 > 0.55;
};

/** A brand font is a font file in the edit's folder, or the name of a font one of the kit's styles already uses. */
function brandFont(name, dir, kit, out) {
  if (/\.(woff2?|ttf|otf)$/i.test(name)) {
    copyFileSync(join(dir, name), join(out, 'assets', basename(name)));
    return { family: 'Brand ' + basename(name, extname(name)), css: [{ src: basename(name), weight: '100 900' }] };
  }
  for (const s of readdirSync(join(kit, 'styles'))) {
    const file = join(kit, 'styles', s, 'style.json');
    if (!existsSync(file)) continue;
    const found = Object.values(JSON.parse(readFileSync(file, 'utf8')).fonts).flat().find((f) => f.family.toLowerCase() === name.toLowerCase());
    if (found) return { family: found.family, css: found.files.map((x) => {
      copyFileSync(join(kit, 'node_modules', x.path), join(out, 'assets', basename(x.path)));
      return { src: basename(x.path), weight: x.weight, range: x.range };
    }) };
  }
  throw new Error(`The kit has no font called "${name}". Put the font file in the folder and use its file name, or leave the font out.`);
}

export function moments(edit, words, duration) {
  const at = (id, side, where) => {
    const w = words.find((x) => x.id === id);
    if (!w) throw new Error(`${where} points at ${id}, which is not in the finished cut.`);
    return w[side];
  };
  const cards = (edit.cards ?? []).map((c, i) => {
    const start = at(c.from, 'start', `Card ${i + 1}`);
    const end = Math.min(duration, c.to ? at(c.to, 'end', `Card ${i + 1}`) + (c.hold ?? 0.35) : duration);
    const items = c.items?.map((x) => ({ ...x, at: at(x.at, 'start', `Card ${i + 1}`) }));
    return { ...c, start, end, ...(items && { items }) };
  });
  const title = edit.title?.text ? { ...edit.title, start: 0, shown: -1, end: Math.min(duration, edit.title.until ? at(edit.title.until, 'end', 'The title') + 0.2 : 2.8) } : null;
  const all = [title, ...cards].filter(Boolean).sort((a, b) => a.start - b.start);
  all.forEach((c, i) => { if (all[i + 1] && c.end > all[i + 1].start) c.end = all[i + 1].start; });
  return { title, cards };
}

export function build({ dir, out, edit, words, cuts, duration, style, styleDir, brand, kit, fontDirs = systemFonts() }) {
  mkdirSync(join(out, 'assets'), { recursive: true });
  const rtl = /^(ar|he|fa|ur)/.test(edit.language);
  const fonts = rtl ? style.fonts.arabic : style.fonts.latin;
  const faces = [...fonts, ...(rtl ? style.fonts.latin : [])].flatMap((f) => f.files.map((x) => {
    copyFileSync(join(kit, 'node_modules', x.path), join(out, 'assets', basename(x.path)));
    return `@font-face{font-family:"${f.family}";font-weight:${x.weight};font-style:${x.style ?? 'normal'};src:url("assets/${basename(x.path)}")${x.range ? `;unicode-range:${x.range}` : ''}}`;
  }));
  // Arabic: Thmanyah when this computer has it, with the style's free font behind it. Latin words in the line use the same font.
  const th = rtl ? thmanyah(fontDirs) : null, arabic = th ? (style.thmanyah ?? ['display', 'sans']).map((r) => th[r]) : [];
  arabic.forEach((f) => f.files.forEach((x) => {
    copyFileSync(x.path, join(out, 'assets', basename(x.path)));
    faces.push(`@font-face{font-family:"${f.family}";font-weight:${x.weight};src:url("assets/${encodeURIComponent(basename(x.path))}")}`);
  }));
  const { title, cards } = moments(edit, words, duration);
  const keys = new Set(edit.keywords ?? []);
  const box = (cls, c, inner, extra = '') => `<div class="${cls}" data-in="${c.shown ?? c.start}" data-out="${c.end}"${extra}>${inner}</div>`;

  const half = (g) => (style.captions.lines === 2 && g.words.length > 1 ? Math.ceil(g.words.length / 2) : g.words.length);
  const word = (w, text = w.text) => `<span class="w${keys.has(w.id) ? ' key' : ''}" data-say="${w.start}"><i></i><span>${esc(text)}</span></span>`;
  // Without this, "Claude Code" inside an Arabic line would read "Code Claude". The mark after the last word stays on the Arabic side.
  const say = (ws) => (rtl ? latinRuns(ws) : [{ words: ws }]).map((r) => {
    const end = r.latin && r.words.length > 1 ? (r.words.at(-1).text.match(STOP)?.[0] ?? '') : '';
    const inner = r.words.map((w, i) => word(w, end && i === r.words.length - 1 ? w.text.slice(0, -end.length) : w.text)).join(' ');
    return r.latin && r.words.length > 1 ? `<bdi dir="ltr">${inner}</bdi>${end ? `<span class="w" data-say="${r.words.at(-1).start}"><span>${esc(end)}</span></span>` : ''}` : inner;
  }).join(' ');
  const captions = groupCaptions(words.filter((w) => w.text), { ...style.captions, cuts }).map((g) => box('cap', g,
    `<p data-fit="${style.captions.width}">${[g.words.slice(0, half(g)), g.words.slice(half(g))].filter((l) => l.length).map((l) => `<span class="ln">${say(l)}</span>`).join(' ')}</p>`));

  const cardHtml = cards.map((c, i) => {
    if (c.kind === 'photo') {
      const file = `photo-${i}${extname(c.file).toLowerCase()}`;
      copyFileSync(join(dir, c.file), join(out, 'assets', file));
      return box('card photo', c, `<figure><img src="assets/${file}" alt="">${c.text ? `<figcaption>${mark(c.text)}</figcaption>` : ''}</figure>`);
    }
    if (c.kind === 'point') return box('card point', c, `<div class="row"><em>${esc(c.n)}</em><p>${mark(c.text)}</p></div>`);
    if (c.kind === 'tags') return box('card tags', c, `${c.text ? `<p>${mark(c.text)}</p>` : ''}<ul>${c.items.map((x) => `<li data-say="${x.at}">${esc(x.text)}</li>`).join('')}</ul>`);
    if (c.kind === 'alert') return box('card alert', c, `<ul>${c.items.map((x) => `<li data-say="${x.at}">${esc(x.text)}</li>`).join('')}</ul>`);
    if (c.kind === 'stat') return box('card stat', c, `<strong dir="ltr">${esc(c.before ?? '')}<span data-count="${Number(c.value)}">0</span>${esc(c.after ?? '')}</strong>${c.text ? `<p>${mark(c.text)}</p>` : ''}<div class="bar"><i></i></div>`);
    if (c.kind === 'cta') return box('card cta', c, `<p data-fit="${style.title.width}">${mark(c.text)}</p>${brand.handle ? `<small dir="ltr">${esc(brand.handle)}</small>` : ''}`);
    throw new Error(`Card ${i + 1} has kind "${c.kind}". Use point, tags, stat, alert, photo or cta.`);
  });

  let logo = '';
  if (brand.logo) {
    const file = 'logo' + extname(brand.logo).toLowerCase();
    copyFileSync(join(dir, brand.logo), join(out, 'assets', file));
    logo = `<img id="logo" src="assets/${file}" alt="">`;
  }
  const starts = [0, ...cuts];
  const shots = starts.map((at, i) => ({ at, length: (starts[i + 1] ?? duration) - at, scale: style.shots[i % style.shots.length] }));
  const colors = { ...style.colors, ...brand.colors };
  // Text on the brand's colour stays readable even when only that one colour is given.
  if (brand.colors?.accent && !brand.colors.onaccent) colors.onaccent = light(brand.colors.accent) ? '#141414' : '#FFFFFF';
  // The first font is for titles, the second (if any) for captions. Latin words inside Arabic use the Arabic font's own Latin letters, so a mixed line looks like one font.
  const own = ['title', 'text'].map((k) => (brand.fonts?.[k] ? brandFont(brand.fonts[k], dir, kit, out) : null));
  own.filter(Boolean).forEach((f) => f.css.forEach((x) => faces.push(`@font-face{font-family:"${f.family}";font-weight:${x.weight};src:url("assets/${x.src}")${x.range ? `;unicode-range:${x.range}` : ''}}`)));
  const family = (n) => (own[n] ? `"${own[n].family}",` : '') + (arabic[n] ? `"${arabic[n].family}",` : '') + [fonts, rtl ? style.fonts.latin : []].filter((l) => l.length).map((l) => `"${(l[n] ?? l[0]).family}"`).join(',');

  writeFileSync(join(out, 'index.html'), `<!doctype html>
<html lang="${edit.language}">
<head><meta charset="utf-8"><title>Reel</title>
<style>
${faces.join('\n')}
:root{${Object.entries(colors).map(([k, v]) => `--${k}:${v}`).join(';')};--head:${family(0)};--body:${family(1)}}
.cap{font-family:var(--body),sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:#000}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:var(--head),sans-serif}
#cam{position:absolute;inset:0;transform-origin:${edit.focus.x * 100}% 42%}
#frame{position:absolute;inset:0;overflow:hidden}
#cam video{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:50% 34%}
#bg{position:absolute;inset:0}
#art{position:absolute;inset:0}
[data-in]{--in:0;--out:0;--life:0;position:absolute;visibility:hidden}
[data-say]{--on:0}
.cta p{white-space:nowrap}
.w,.key{position:relative;display:inline-block;font-weight:inherit}.w>span,.key>span{position:relative}.w>i,.key>i{position:absolute}
${readFileSync(join(kit, 'lib/cards.css'), 'utf8')}
${readFileSync(join(styleDir, 'style.css'), 'utf8')}
</style></head>
<body>
<div id="root" data-composition-id="reel" data-start="0" data-duration="${duration}" data-width="1080" data-height="1920" data-fps="30" data-no-timeline>
<div id="bg"></div>
<div id="frame"><div id="cam"><video id="footage" class="clip" src="assets/cut.mp4" data-start="0" data-duration="${duration}" data-track-index="0" muted playsinline></video></div></div>
<audio id="voice" src="assets/voice.wav" data-start="0" data-duration="${duration}" data-track-index="1" data-volume="1"></audio>
<div id="art" dir="${rtl ? 'rtl' : 'ltr'}" data-layout-allow-overlap>
${existsSync(join(styleDir, 'extra.html')) ? readFileSync(join(styleDir, 'extra.html'), 'utf8') : ''}
${logo}
${title ? box('title', title, title.text.split('\n').map((l, i) => `<div class="line" style="--n:${i}"><p data-fit="${style.title.width}">${mark(l)}</p></div>`).join('')) : ''}
${cardHtml.join('\n')}
${captions.join('\n')}
</div>
</div>
<script>window.REEL=${JSON.stringify({ enter: style.enter, leave: style.leave, word: style.word, drift: style.drift, scenes: style.scenes ?? 1, duration, shots })}</script>
<script>${readFileSync(join(kit, 'lib/player.js'), 'utf8')}</script>
</body></html>
`);
  return { title, cards, captions: captions.length, ...(rtl && { arabicFont: th ? 'Thmanyah' : fonts[0].family }) };
}
