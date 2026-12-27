// Writes the page that gets rendered: footage, captions, title and cards in the chosen style.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { MODULES } from './modules.mjs';
import { H, W } from './media.mjs';
import { BIG, sceneKit } from './scenes.mjs';
import { inkOn, readable } from './color.mjs';
import { groupCaptions, halves } from './edit.mjs';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const mark = (s) => esc(s).replace(/\*(.+?)\*/g, '<b class="key"><i></i><span>$1</span></b>');

/** How calm or lively it feels: zoom strength, slow push-in, speed of the graphics, and the longest time one framing stays. */
const PACE = { calm: { zoom: 0.6, drift: 0.7, enter: 1.25, stay: 5.5 }, normal: { zoom: 1, drift: 1, enter: 1, stay: 3.6 }, fast: { zoom: 1.45, drift: 1.3, enter: 0.8, stay: 2.4 } };

/** A long take gets a new framing at the start of a caption, so the picture never sits still for long. */
export function frameShots(cuts, captions, duration, scales, pace) {
  const p = PACE[pace] ?? PACE.normal, starts = [0, ...cuts], out = [];
  starts.forEach((from, i) => {
    const to = starts[i + 1] ?? duration;
    out.push(from);
    for (const c of captions) if (c.start - out.at(-1) >= p.stay && c.start > from && to - c.start >= 1.2) out.push(c.start);
  });
  return out.map((at, i) => ({ at, length: (out[i + 1] ?? duration) - at, scale: Math.round((1 + (scales[i % scales.length] - 1) * p.zoom) * 1000) / 1000 }));
}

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
      copyFileSync(join(MODULES, x.path), join(out, 'assets', basename(x.path)));
      return { src: basename(x.path), weight: x.weight, range: x.range };
    }) };
  }
  // Not one of ours: used when it is installed on this computer, otherwise the style's own font shows.
  return { family: name, css: [] };
}

// Paint that runs across the screen, or a sheet of paper that is pulled over it.
const WIPES = {
  paint: '<svg viewBox="0 0 2600 1920" preserveAspectRatio="none"><path class="p2" d="M420 0C300 150 520 260 380 420S120 640 300 800 520 960 330 1130 60 1290 240 1480 440 1700 300 1920H2240C2380 1760 2160 1650 2290 1480S2540 1330 2360 1130 2150 960 2300 780 2500 560 2330 400 2200 180 2320 0Z"/><path class="p1" d="M500 0C390 170 600 280 460 440S220 650 390 800 610 980 420 1130 170 1290 330 1470 520 1700 390 1920H2150C2280 1770 2080 1650 2200 1480S2430 1320 2270 1130 2060 960 2210 780 2400 570 2240 400 2110 180 2230 0Z"/></svg>',
  sheet: '<div class="sh"></div>',
};

const BEHIND = ['title', 'stat'];

export function moments(edit, words, duration) {
  const at = (id, side, where) => {
    const w = words.find((x) => x.id === id);
    if (!w) throw new Error(`${where} points at ${id}, which is not in the finished cut.`);
    return w[side];
  };
  const cards = (edit.cards ?? []).map((c, i) => {
    const name = `Card ${i + 1}`, start = at(c.from, 'start', name);
    const end = Math.min(duration, c.to ? at(c.to, 'end', name) + (c.hold ?? 0.35) : duration);
    // Objects may be plain names; they then come with the card.
    const list = c.things ? c.things.map((x) => (typeof x === 'string' ? { thing: x, at: c.from } : x)) : c.thing && c.kind === 'thing' ? [{ thing: c.thing, at: c.from, text: c.label }] : c.items;
    const items = list?.map((x) => ({ ...x, at: at(x.at ?? c.from, 'start', name) }));
    // A card of things comes with its first thing, never as an empty stage before it.
    const first = items?.length && ['thing', 'cross', 'alert'].includes(c.kind) ? Math.max(start, Math.min(...items.map((x) => x.at)) - 0.12) : start;
    return { ...c, start: Math.min(first, end - 0.5), end, ...(items && { items }), ...(c.kind === 'versus' && { second: at(c.right.at ?? c.from, 'start', name) }) };
  });
  const title = edit.title?.text ? { ...edit.title, start: 0, shown: -1, end: Math.min(duration, edit.title.until ? at(edit.title.until, 'end', 'The title') + 0.2 : 2.8) } : null;
  const all = [title, ...cards].filter(Boolean).sort((a, b) => a.start - b.start);
  // One card stays until the next when they are close, so the stage is never empty in between.
  all.forEach((c, i) => { const next = all[i + 1]?.start; if (next !== undefined && c.end > next - 1.3) c.end = next; });
  const dusk = (edit.dusk ?? []).map((d) => ({ a: at(d.from, 'start', 'The evening light'), b: at(d.to, 'end', 'The evening light') }));
  return { title, cards, dusk };
}

/** Where the picture changes with a wipe: on a big card or a cut, never close together. */
export function pickWipes(cards, cuts, duration, gap = 5) {
  const out = [], want = [...cards.filter((c) => BIG.has(c.kind) || c.kind === 'split' || c.kind === 'cta').map((c) => c.start), ...cuts].filter((t) => t > 1.6 && t < duration - 1);
  for (const t of want) if (out.length < Math.ceil(duration / 7) && out.every((x) => Math.abs(x - t) >= gap)) out.push(t);
  return out.sort((a, b) => a - b);
}

/** Stretches in which the cut-out person is needed. */
export function cutRanges({ title, cards }, style, duration) {
  if (style.person !== 'behind') return [[0, duration]];
  const out = [];
  for (const c of [title, ...cards].filter((x) => x && (x === title || BEHIND.includes(x.kind)))) {
    const last = out.at(-1);
    if (last && c.start - last[1] < 0.5) last[1] = c.end; else out.push([c.start, c.end]);
  }
  return out;
}

export function build({ dir, out, edit, words, cuts, duration, style, styleDir, brand, kit, timing, who, cutFiles = [] }) {
  mkdirSync(join(out, 'assets'), { recursive: true });
  const rtl = /^(ar|he|fa|ur)/.test(edit.language);
  const fonts = rtl ? style.fonts.arabic : style.fonts.latin;
  const faces = [...fonts, ...(rtl ? style.fonts.latin : [])].flatMap((f) => f.files.map((x) => {
    copyFileSync(join(MODULES, x.path), join(out, 'assets', basename(x.path)));
    return `@font-face{font-family:"${f.family}";font-weight:${x.weight};font-style:${x.style ?? 'normal'};src:url("assets/${basename(x.path)}")${x.range ? `;unicode-range:${x.range}` : ''}}`;
  }));
  const { title, cards, dusk } = timing ?? moments(edit, words, duration);
  const keys = new Set(edit.keywords ?? []);
  const colors = { ...style.colors, ...style.looks?.[edit.look], ...brand.colors };
  // Text stays readable whatever colour is given: --lite sits on dark, --deep sits on the light paper.
  if (brand.colors?.accent && !brand.colors.onaccent) colors.onaccent = inkOn(brand.colors.accent);
  colors.lite = readable(colors.accent, '#1B1814');
  colors.deep = readable(colors.accent, colors.paper, 3);
  const size = { big: 1.22, bigger: 1.45 }[edit.captions] ?? 1, big = size > 1, pace = PACE[edit.pace] ?? PACE.normal;
  const capRule = big ? { ...style.captions, maxWords: Math.max(2, style.captions.maxWords - 1), maxChars: Math.round(style.captions.maxChars * 0.95 / size) } : style.captions;
  const box = (cls, c, inner, extra = '') => `<div class="${cls}" data-in="${c.shown ?? c.start}" data-out="${c.end}"${extra}>${inner}</div>`;

  const say = (ws) => ws.map((w) => `<span class="w${keys.has(w.id) ? ' key' : ''}" data-say="${w.start}"><i></i><span>${esc(w.text)}</span></span>`).join(' ');
  const groups = groupCaptions(words.filter((w) => w.text), capRule);
  const captions = groups.map((g, i) => box(i % 2 ? 'cap alt' : 'cap', g,
    `<p data-fit="${style.captions.width}">${(style.captions.lines === 2 ? halves(g.words) : [g.words]).map((l) => `<span class="ln" data-say="${l[0].start}">${say(l)}</span>`).join(' ')}</p>`));

  // The person: where the head is in the picture, and where it goes when a card needs the room.
  const free = style.person === 'sticker' && who, face = edit.focus.face ?? (who ? Math.min(0.7, (who.crown + who.head * 0.72) / H) : 0.46);
  const crown = who?.crown ?? Math.max(40, face * H - 330), headH = Math.max(260, (face * H - crown) * 1.9), middle = who?.middle ?? 0.5;
  // Close to the camera there is no room above the head, so words get their own space instead.
  const tight = style.moveOn === 'big' && crown < 600;
  const place = (l) => {
    let [L, T, R, B] = free ? [0, 0, 0, 0] : l.f; const wide = W - L - R, target = free ? l.free.crown : l.crown ?? null;
    // Captions sit under the chin, not on the mouth, and stay above what the app draws over the bottom.
    const under = (s, y) => (who ? Math.max(l.cap, Math.min(style.captions.lines === 2 ? 1490 : 1560, y + (crown + headH * 1.04) * s)) : l.cap);
    if (!free && target === null) return { s: 1, x: 0, y: 0, l: L, t: T, r: R, b: B, rad: l.rad ?? 0, cap: under(1, 0) };
    const top = style.popout && !who ? T + 50 : target, head = free ? l.free.head : l.head;
    const least = free ? 0.3 : wide / W;
    let s = Math.max(least, Math.min(free ? 1.5 : 1.3, head / headH), (H - B - top) / (H - crown));
    // The picture always reaches the top of its frame.
    if (!free) s = Math.max(s, (top - T) / crown);
    // A face very close to the camera gets a narrower frame, so the captions do not cover the mouth.
    const room = who ? Math.max(0.55, (1490 - top) / (headH * 0.92), (top - T) / crown) : s;
    if (!free && room < s) {
      s = room;
      L = R = Math.max(L, (W - W * s) / 2);
      B = Math.max(B, H - top - (H - crown) * s);
    }
    const x = free ? W / 2 - middle * W * s : Math.min(L, Math.max(W - R - W * s, W / 2 - middle * W * s));
    return { s, x, y: top - crown * s, l: L, t: T, r: R, b: B, rad: l.rad ?? 0, cap: free ? l.free.cap : under(s, top - crown * s) };
  };
  const rest = place(style.layout.rest), stage = place(style.layout.stage);

  // A sign like % or $ is as big as the number, a word like "days" is smaller.
  const unit = (s) => (!s ? '' : /\p{L}{2}/u.test(s) ? `<small>${esc(s)}</small>` : esc(s));
  const scene = sceneKit({ dir, out, kit, esc, mark, style });
  let clips = 0;
  // The person's own video again, inside a phone or in tiles, each a moment apart.
  const again = (c, shift, look) => `<video id="own${clips++}" class="clip" src="assets/cut.mp4" data-start="${c.start}" data-duration="${(c.end - c.start).toFixed(3)}" data-media-start="${Math.max(0, c.start - shift).toFixed(3)}" data-track-index="${10 + clips}" muted playsinline style="${look}"></video>`;
  const eyeAt = `${(middle * 100).toFixed(1)}% ${(face * 100).toFixed(1)}%`;
  const tiles = (c) => { const n = [2, 3, 4, 6].includes(c.count) ? c.count : 4; return `<div class="tiles t${n}">${Array.from({ length: n }, (_, i) => `<div data-late="${(i / n / 2).toFixed(2)}" data-soon><section>${again(c, i * 0.5, `object-position:${eyeAt};transform-origin:${eyeAt};transform:scale(${[1, 1.7, 1.3, 2.1, 1.15, 1.5][i]})`)}</section></div>`).join('')}</div>`; };
  const back = [], front = [];
  const cardHtml = cards.map((c, i) => {
    const n = `Card ${i + 1}`, extra = c.thing && !['thing', 'typing'].includes(c.kind) ? scene.obj({ thing: c.thing, at: c.start }, n, 'extra') : '';
    const cls = `card ${c.kind}${BIG.has(c.kind) || tight ? ' big' : ''}${extra ? ' has' : ''}`;
    if (scene.draw[c.kind]) return box(`${cls} v`, c, scene.draw[c.kind](c, n, c.kind === 'split' ? tiles(c) : c.kind === 'phone' && !c.file ? again(c, 0, `object-position:${eyeAt}`) : ''));
    if (c.kind === 'photo') return box(`${cls} v`, c, `<figure><img src="${scene.picture(c.file, n)}" alt="">${c.text ? `<figcaption>${mark(c.text)}</figcaption>` : ''}</figure>`);
    if (c.kind === 'point') return box(cls, c, `${extra}<div class="row">${c.n === undefined || c.n === '' ? '' : `<em>${esc(c.n)}</em>`}<p>${mark(c.text).replace(/\n/g, '<br>')}</p></div>`);
    if (c.kind === 'tags') return box(cls, c, `${c.text ? `<p>${mark(c.text)}</p>` : ''}<ul>${c.items.map((x) => `<li data-say="${x.at}">${esc(x.text)}</li>`).join('')}</ul>`);
    if (c.kind === 'alert') return box(cls, c, `<ul>${c.items.map((x) => `<li data-say="${x.at}">${esc(x.text)}</li>`).join('')}</ul>`);
    if (c.kind === 'stat') return box(cls, c, `${extra}<strong dir="${/[\u0600-\u06ff]/.test(`${c.before ?? ''}${c.after ?? ''}`) ? 'rtl' : 'ltr'}" data-fit="${style.title.width}">${unit(c.before)}<span data-count="${Number(c.value)}">0</span>${unit(c.after)}</strong>${c.text ? `<p data-fit="${style.title.width}">${mark(c.text)}</p>` : ''}<div class="bar"><i></i></div>`);
    if (c.kind === 'cta') return box(cls, c, `${extra}${c.text.split('\n').map((l) => `<div class="cl"><p data-fit="${style.title.width - 60}">${mark(l)}</p></div>`).join('')}${brand.handle ? `<small dir="ltr">${esc(brand.handle)}</small>` : ''}`);
    throw new Error(`${n} has kind "${c.kind}". Use thing, grid, cross, versus, typing, phone, split, point, tags, stat, alert, photo or cta.`);
  });
  cards.forEach((c, i) => (BEHIND.includes(c.kind) && !tight && who && style.person === 'behind' ? back : front).push(cardHtml[i]));
  if (title) {
    const thing = title.thing ? scene.obj({ thing: title.thing, at: -1 }, 'The title', 'extra') : '';
    (style.person === 'behind' && who && !tight ? back : front).unshift(box(`title${tight ? ' big' : ''}${thing ? ' has' : ''}`, title, `${thing}${title.text.split('\n').map((l, i) => `<div class="line" style="--n:${i}"><p data-fit="${style.title.width}">${mark(l)}</p></div>`).join('')}`));
  }

  let logo = '';
  if (brand.logo) {
    const file = 'logo' + extname(brand.logo).toLowerCase();
    copyFileSync(join(dir, brand.logo), join(out, 'assets', file));
    logo = `<img id="logo" src="assets/${file}" alt="">`;
  }
  const shots = frameShots(cuts, groups, duration, style.shots, edit.pace), wipes = style.wipe ? pickWipes(cards, cuts, duration, pace === PACE.fast ? 3.5 : 5) : [];
  // The paper changes with every new thought: a cut or a new card.
  const scenes = [0, ...cuts, ...cards.map((c) => c.start), ...(title ? [title.end] : [])].sort((a, b) => a - b).filter((t, i, l) => !i || t - l[i - 1] > 0.9 || wipes.includes(t));
  // The first font is for titles, the second (if any) for captions. Latin names inside Arabic use the style's Latin font.
  const own = ['title', 'text'].map((k) => (brand.fonts?.[k] ? brandFont(brand.fonts[k], dir, kit, out) : null));
  own.filter(Boolean).forEach((f) => f.css.forEach((x) => faces.push(`@font-face{font-family:"${f.family}";font-weight:${x.weight};src:url("assets/${x.src}")${x.range ? `;unicode-range:${x.range}` : ''}}`)));
  const family = (n) => (own[n] ? `"${own[n].family}",` : '') + [fonts, rtl ? style.fonts.latin : []].filter((l) => l.length).map((l) => `"${(l[n] ?? l[0]).family}"`).join(',');

  writeFileSync(join(out, 'index.html'), `<!doctype html>
<html lang="${edit.language}">
<head><meta charset="utf-8"><title>Reel</title>
<style>
${faces.join('\n')}
:root{${Object.entries(colors).map(([k, v]) => `--${k}:${v}`).join(';')};--cs:${size};--face:${face};--crown:${crown}px;--head:${family(0)};--body:${family(1)}}
.cap{font-family:var(--body),sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;background:#000}
#root{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:var(--head),sans-serif}
#foot,#pop,#behind,#art,#shade{position:absolute;inset:0}
.cam{position:absolute;inset:0;transform-origin:0 0}
.cam video{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover}
#mat{position:absolute}
#wipe{position:absolute;inset:0;--w:0;visibility:hidden}
#bg{position:absolute;inset:0}
[data-in]{--in:0;--out:0;--life:0;position:absolute;visibility:hidden}
[data-say]{--on:0}
.cta p{white-space:nowrap}
.cap .ln{--on:0}
.w,.key{position:relative;display:inline-block;font-weight:inherit}.w>span,.key>span{position:relative}.w>i,.key>i{position:absolute}
${readFileSync(join(kit, 'lib/cards.css'), 'utf8')}
${readFileSync(join(styleDir, 'style.css'), 'utf8')}
</style></head>
<body>
<div id="root" data-composition-id="reel" data-start="0" data-duration="${duration}" data-width="1080" data-height="1920" data-fps="30" data-no-timeline>
<div id="bg"></div>
${free ? '' : '<div id="mat"></div>'}
${free ? '' : `<div id="foot"><div class="cam"><video id="footage" class="clip" src="assets/cut.mp4" data-start="0" data-duration="${duration}" data-track-index="0" muted playsinline></video></div></div>`}
<div id="shade"></div>
<div id="behind" dir="${rtl ? 'rtl' : 'ltr'}" data-layout-allow-overlap>
${back.join('\n')}
</div>
${cutFiles.length ? `<div id="pop"><div class="cam">${cutFiles.map((c, i) => `<video id="cutout${i}" class="clip" src="assets/${c.file}" data-start="${c.from}" data-duration="${(c.to - c.from).toFixed(3)}" data-track-index="${2 + i}" muted playsinline></video>`).join('')}</div></div>` : ''}
<audio id="voice" src="assets/voice.wav" data-start="0" data-duration="${duration}" data-track-index="1" data-volume="1"></audio>
<div id="art" dir="${rtl ? 'rtl' : 'ltr'}" data-layout-allow-overlap>
${existsSync(join(styleDir, 'extra.html')) ? readFileSync(join(styleDir, 'extra.html'), 'utf8') : ''}
${logo}
${front.join('\n')}
${captions.join('\n')}
</div>
${style.wipe ? `<div id="wipe">${WIPES[style.wipe]}</div>` : ''}
</div>
<script>window.REEL=${JSON.stringify({ cap: 0.16, enter: style.enter * pace.enter, leave: style.leave, word: style.word, drift: style.drift * pace.drift, reveal: style.captions.reveal ?? 'word', patterns: style.scenes ?? 1, duration, shots, scenes, wipes, dusk, rest, stage, moveOn: style.moveOn, stageZoom: style.stageZoom ?? 0.4, free: Boolean(free), popout: Boolean(style.popout && who), smear: style.smear ?? 0, eye: { x: middle * W, y: face * H } })}</script>
<script>${readFileSync(join(kit, 'lib/player.js'), 'utf8')}</script>
</body></html>
`);
  return { title, cards, wipes, captions: captions.length };
}
