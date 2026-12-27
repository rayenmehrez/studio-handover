// The cards that show a thing instead of saying it: objects, calendars, crossed-out words, before and after, a phone, tiles.
import { copyFileSync, existsSync } from 'node:fs';
import { basename, join } from 'node:path';

/** Kinds that need the top half of the picture, so the person moves down to make room. */
export const BIG = new Set(['thing', 'grid', 'cross', 'versus', 'typing', 'phone', 'photo', 'alert']);

// Every object moves the way the real one does. Anything not named here drops in and settles.
const ACT = {
  shake: 'clock bell phone stopwatch bomb battery-low warning exclamation megaphone', rise: 'rocket balloon plane chart sun', swing: 'magnet key lock medal hanger scissors magic pencil',
  light: 'idea', rain: 'money coin sparkles party', beat: 'heart fire star speech', spin: 'gear dice globe target ball', fall: 'chart-down box books pin bag', turn: 'hourglass',
};
const act = (name) => Object.keys(ACT).find((k) => ACT[k].split(' ').includes(name)) ?? 'drop';

export function sceneKit({ dir, out, kit, esc, mark, style, cutFile }) {
  const picture = (name, card) => {
    const own = /\.(png|webp|jpe?g)$/i.test(name), from = own ? join(dir, name) : join(kit, 'things', name + '.png');
    if (!existsSync(from)) throw new Error(own ? `${card} uses ${name}, which is not in the folder.` : `${card} asks for the object "${name}". Run "reel things" to see the names.`);
    copyFileSync(from, join(out, 'assets', basename(from)));
    return `assets/${basename(from)}`;
  };
  const obj = (x, card, cls = '') => {
    const src = picture(x.thing, card), a = x.act ?? act(x.thing);
    const rain = a === 'rain' ? Array.from({ length: 9 }, (_, i) => `<img class="drop" style="--i:${i}" src="${src}" alt="">`).join('') : '';
    return `<span class="obj ${a} ${cls}" data-say="${x.at}">${rain}<span class="mv"><img src="${src}" alt="">${a === 'light' ? '<b class="glow"></b>' : ''}</span>${x.text ? `<em data-fit="${x.wide ?? 560}">${mark(x.text)}</em>` : ''}</span>`;
  };
  const line = (t, w = style.title.width) => (t ? `<p class="say"><span data-fit="${w}">${mark(t)}</span></p>` : '');

  const draw = {
    thing: (c, n) => `<div class="objs n${c.items.length}">${c.items.map((x) => obj({ ...x, wide: c.items.length > 1 ? 380 : 700 }, n)).join('')}</div>${line(c.text)}`,
    grid(c) {
      const count = Math.max(1, Math.min(100, Math.round(c.count))), on = Math.min(count, c.on ?? count), shape = c.shape ?? (count <= 31 ? 'day' : 'dot');
      const cols = shape === 'day' ? 7 : shape === 'phone' ? Math.min(count, 7) : Math.min(20, Math.ceil(Math.sqrt(count * 1.9)));
      const cells = Array.from({ length: count }, (_, i) => `<li class="${i < on ? 'on' : ''}" style="--i:${i}" data-late="${(i / Math.max(1, on - 1)).toFixed(3)}"><i></i><span>${shape === 'day' ? i + 1 : ''}</span></li>`).join('');
      return `<div class="sheet grid ${shape}"><header>${shape === 'day' ? '<b></b><b></b><b></b><b></b><b></b>' : ''}<span data-fit="700">${mark(c.text ?? '')}</span></header><ul style="--cols:${cols}">${cells}</ul></div>`;
    },
    cross: (c) => `<ul class="crossed">${c.items.map((x, i) => `<li data-say="${x.at}" class="${c.keep && i === c.items.length - 1 ? 'keep' : ''}"><span data-fit="${style.title.width - 60}">${esc(x.text)}</span><i></i></li>`).join('')}</ul>`,
    versus: (c, n) => `${line(c.text)}<div class="pair">${[[c.left, 'no', c.start], [c.right, 'yes', c.second]].map(([s, k, at]) => `<div class="sheet side ${k}" data-say="${at}">${s.thing ? obj({ thing: s.thing, at }, n) : ''}<strong data-fit="360">${mark(s.text)}</strong><u></u></div>`).join('')}</div>`,
    typing: (c, n) => `<div class="sheet type"><img src="${picture(c.thing ?? 'magnifier', n)}" alt=""><span data-type="${esc(c.text)}"></span><i></i></div>`,
    phone: (c, n, own) => `<div class="tel"><div class="glass">${c.file ? `<img src="${picture(c.file, n)}" alt="">` : own}</div></div>${line(c.text, 420)}`,
    split(c, n, own) { return own; },
  };
  return { draw, obj, picture };
}
