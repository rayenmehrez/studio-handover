// Small sounds on what appears, quiet and under the voice. They come with the renderer (Pixabay Content License, free for commercial videos).
import { existsSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { MODULES } from './modules.mjs';
import { run } from './media.mjs';

const DIR = join(MODULES, 'hyperframes/dist/skills/media-use/audio/assets/sfx');
// file, loudness in dB after levelling by ear-peak, longest part used
const KIT = {
  whoosh: ['whoosh-short', -17, 0.57], pop: ['pop', -17, 0.5], click: ['click-soft', -14, 0.36], hit: ['impact-bass-1', -24, 1.1],
  ping: ['ping', -17, 1.2], sparkle: ['sparkle', -24, 1.6], note: ['notification', -20, 1.4], type: ['typing', -9, 1.5], key: ['key-press', -10, 0.4], chime: ['chime', -14, 2.2],
};

/** What is heard and when, from what is on the screen. */
export function soundsFor({ title, cards, wipes = [] }) {
  const out = [], add = (at, name) => at >= 0 && out.push({ at, name });
  if (title) add(0.02, 'hit');
  for (const t of wipes) add(t - 0.3, 'whoosh');
  for (const c of cards) {
    const near = wipes.some((t) => Math.abs(t - c.start) < 0.5), items = (c.items ?? []).map((x) => x.at);
    if (!near && ['point', 'photo', 'phone', 'versus', 'grid', 'split', 'typing'].includes(c.kind)) add(c.start - 0.05, 'whoosh');
    if (c.kind === 'thing') items.forEach((t) => add(t, 'pop'));
    if (c.kind === 'tags') items.forEach((t) => add(t, 'pop'));
    if (c.kind === 'alert') items.forEach((t) => add(t, 'note'));
    if (c.kind === 'cross') items.forEach((t, i) => add(t + 0.4, c.keep && i === items.length - 1 ? 'ping' : 'key'));
    if (c.kind === 'point') add(c.start + 0.18, 'click');
    if (c.kind === 'stat') add(c.start + 0.1, 'ping');
    if (c.kind === 'versus') add(c.second + 0.2, 'ping');
    if (c.kind === 'typing') add(c.start + 0.2, 'type');
    if (c.kind === 'grid') for (let i = 0; i < 6; i++) add(c.start + 0.35 + i * 0.16, 'key');
    if (c.kind === 'cta') add(c.start + 0.05, 'chime');
  }
  // Never two of the same at once.
  return out.sort((a, b) => a.at - b.at).filter((s, i, l) => !l.slice(0, i).some((p) => p.name === s.name && s.at - p.at < 0.11));
}

export function addSounds(wav, list) {
  const files = [...new Set(list.map((s) => s.name))].filter((n) => existsSync(join(DIR, KIT[n][0] + '.mp3')));
  if (!files.length) return 0;
  const used = list.filter((s) => files.includes(s.name)), f = [];
  files.forEach((n, i) => {
    const same = used.filter((s) => s.name === n), [, db, long] = KIT[n];
    f.push(`[${i + 1}:a]atrim=0:${long},aresample=48000,aformat=channel_layouts=stereo,afade=t=out:st=${(long * 0.7).toFixed(2)}:d=${(long * 0.3).toFixed(2)},volume=${db}dB${same.length > 1 ? `,asplit=${same.length}` : ''}${same.map((_, k) => `[e${i}_${k}]`).join('')}`);
    same.forEach((s, k) => f.push(`[e${i}_${k}]adelay=${Math.round(Math.max(0, s.at) * 1000)}:all=1[d${i}_${k}]`));
  });
  const all = files.flatMap((n, i) => used.filter((s) => s.name === n).map((_, k) => `[d${i}_${k}]`));
  f.push(`[0:a]${all.join('')}amix=inputs=${all.length + 1}:normalize=0:duration=first,alimiter=limit=0.8:level=false[o]`);
  const script = wav + '.sfx.txt', out = wav + '.mix.wav';
  writeFileSync(script, f.join(';\n'));
  const v = Number(/^ffmpeg version n?(\d+)\./.exec(run('ffmpeg', ['-version']).stdout)?.[1] ?? 99);
  run('ffmpeg', ['-v', 'error', '-y', '-i', wav, ...files.flatMap((n) => ['-i', join(DIR, KIT[n][0] + '.mp3')]), v < 7 ? '-filter_complex_script' : '-/filter_complex', script, '-map', '[o]', '-c:a', 'pcm_s16le', out]);
  renameSync(out, wav);
  return used.length;
}
