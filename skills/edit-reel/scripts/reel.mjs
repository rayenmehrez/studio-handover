#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { findSpeech, planSegments, retime, wordsFromWhisper } from './lib/edit.mjs';
import { FPS, cut, light, probe, run, speechModel, transcribe, voice } from './lib/media.mjs';
import { download, isLink } from './lib/link.mjs';
import { pick, setup } from './lib/setup.mjs';
import { build, cutRanges, moments } from './lib/build.mjs';
import { canCut, cutOut } from './lib/cutout.mjs';
import { addSounds, soundsFor } from './lib/sound.mjs';
import { verify } from './lib/verify.mjs';
import { ending, readRequest } from './lib/request.mjs';
import { inkOn, luminance } from './lib/color.mjs';
import { MODULES } from './lib/modules.mjs';

const KIT = dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const save = (f, d) => writeFileSync(f, JSON.stringify(d, null, 2) + '\n');
const styles = () => readdirSync(join(KIT, 'styles')).filter((s) => existsSync(join(KIT, 'styles', s, 'style.json')));
const hyperframes = (args) => {
  // The renderer's usage reporting stays off: a buyer's videos are nobody else's business.
  Object.assign(process.env, { HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1' });
  return run(process.execPath, [join(MODULES, 'hyperframes/bin/hyperframes.mjs'), ...args]);
};

const MAX = 120;
const SOUND = { calm: { gap: 0.55, before: 0.12, after: 0.25 }, normal: { gap: 0.3 }, fast: { gap: 0.22, before: 0.05, after: 0.08 } };

/** The file named in the message, in the folder that is open or one or two folders below it. */
function findVideo(name, root = process.cwd()) {
  const want = basename(name).normalize('NFC').toLowerCase(), found = [];
  const look = (dir, deep) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const at = join(dir, e.name);
      if (e.isFile() && e.name.normalize('NFC').toLowerCase() === want) found.push(at);
      else if (e.isDirectory() && deep) try { look(at, deep - 1); } catch { /* a folder we may not open */ }
    }
  };
  look(root, 2);
  return found.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

/** Everything the buyer chose on the page, so nobody has to ask it again. */
function chosen(file) {
  const r = readRequest(readFileSync(file, 'utf8')), [main, light] = r.colors, colors = {};
  if (main) Object.assign(colors, { accent: main, onaccent: inkOn(main) });
  // Only a really light colour can carry the paper and the white text of a style.
  if (light && luminance(light) > 0.72) colors.paper = light;
  return { ...r, brand: { colors, handle: r.handle, logo: '', ...(r.font && { fonts: { title: r.font } }) } };
}

async function start(video, { out, style, lang, request, long }) {
  const ask = request ? chosen(request) : null;
  if (ask) {
    style = ask.style; lang = ask.language;
    video ??= ask.video.link ?? (ask.video.name && findVideo(ask.video.name));
    if (!video && ask.video.name) console.log(`"${ask.video.name}" is not in this folder.`);
  }
  video ??= pick('video');
  if (!styles().includes(style)) throw new Error(`No style called "${style}". Choose from: ${styles().join(', ')}`);
  const linked = isLink(video);
  const home = join(homedir(), process.platform === 'darwin' ? 'Movies' : 'Videos', 'Reel Studio');
  const dir = out ? resolve(out) : join(home, linked ? `reel-${Date.now()}` : basename(video, extname(video)));
  if (existsSync(join(dir, 'edit.json'))) throw new Error(`${dir} already has an edit. Choose another folder with --out.`);
  mkdirSync(dir, { recursive: true });
  const src = linked ? await download(video, dir) : resolve(video);
  const info = probe(src);
  if (info.duration > MAX + 1 && !long) throw new Error(`This video is ${Math.floor(info.duration / 60)}:${String(Math.round(info.duration % 60)).padStart(2, '0')} long. The studio takes up to 2 minutes. Ask which part to use, or run again with --long.`);
  const pace = SOUND[ask?.pace ?? 'normal'];
  const { samples, rate } = voice(src, join(dir, 'voice.wav'));
  const speech = findSpeech(samples, rate, { minSilence: pace.gap });
  if (!speech.length) throw new Error('No speech found in this video.');
  const { json, language } = transcribe(join(dir, 'voice.wav'), lang, join(dir, 'whisper'));
  // Short gaps between words pin the word times; only longer ones are cut.
  const words = wordsFromWhisper(json, findSpeech(samples, rate, { minSilence: 0.1, minSpeech: 0.04 }));
  const segments = planSegments(words, speech, info.duration, pace);
  save(join(dir, 'transcript.json'), words);
  save(join(dir, 'edit.json'), { source: src, style, language, focus: { x: 0.5, y: 0.5 }, title: { text: '', until: null }, keywords: [], cards: [], segments,
    ...(ask && { look: ask.look, pace: ask.pace, captions: ask.captions, kind: ask.kind, length: ask.length, about: ask.about, end: ask.end, logoWanted: ask.logo }) });
  if (!existsSync(join(dir, 'brand.json'))) save(join(dir, 'brand.json'), ask?.brand ?? { colors: {}, handle: '', logo: '' });
  show(dir);
}

function show(dir) {
  const edit = read(join(dir, 'edit.json')), words = read(join(dir, 'transcript.json'));
  const kept = edit.segments.filter((s) => s.keep).reduce((n, s) => n + s.end - s.start, 0);
  console.log(`${dir}\nstyle ${edit.style}, language ${edit.language}\nkept ${kept.toFixed(1)} s${edit.length ? `, the message asks for about ${edit.length} s` : ''}${edit.kind ? `\nkind of video: ${edit.kind}` : ''}${edit.about ? `\nabout: ${edit.about}` : ''}${edit.logoWanted ? '\na logo is wanted: ask for the file once, copy it here and name it in brand.json' : ''}\n`);
  for (const s of edit.segments) {
    const own = words.filter((w) => (w.start + w.end) / 2 >= s.start && (w.start + w.end) / 2 <= s.end);
    console.log(`${s.keep ? 'KEEP' : 'cut '} ${s.id} ${s.start.toFixed(2)}-${s.end.toFixed(2)} ${s.why ? `(${s.why}) ` : ''}${own.map((w) => `${w.id}:${w.text}`).join(' ')}`);
  }
}

/** The ending chosen on the page, on the last words, long enough to read. Your own cta card wins. */
function lastCard(edit, line) {
  const text = ending(edit.end ?? {}, edit.language);
  if (!text || edit.cards.some((c) => c.kind === 'cta')) return;
  const first = line.words.findLast((w) => line.duration - w.start >= 2.4) ?? line.words[0];
  const from = line.words.find((w) => w.start >= (line.cuts.at(-1) ?? 0) && line.duration - w.start <= 4) ?? first;
  edit.cards.push({ kind: 'cta', text, from: line.duration - from.start >= 1.8 ? from.id : first.id });
}

function make(dir, { draft, look, style: asked }) {
  const edit = read(join(dir, 'edit.json')), brand = read(join(dir, 'brand.json')), words = read(join(dir, 'transcript.json'));
  if (asked) edit.style = asked;
  if (!styles().includes(edit.style)) throw new Error(`No style called "${edit.style}". Choose from: ${styles().join(', ')}`);
  const styleDir = join(KIT, 'styles', edit.style), style = read(join(styleDir, 'style.json'));
  const info = probe(edit.source), page = join(dir, 'page-' + edit.style), snap = (t) => Math.round(t * FPS) / FPS;
  mkdirSync(join(page, 'assets'), { recursive: true });
  const segments = edit.segments.map((s) => ({ ...s, start: snap(s.start), end: snap(s.end) }));
  const kept = segments.filter((s) => s.keep);
  if (!kept.length) throw new Error('Every segment is cut, so there is nothing to show.');
  const next = segments[segments.indexOf(kept.at(-1)) + 1];
  kept.at(-1).end = snap(Math.min(kept.at(-1).end + 0.45, next?.start ?? info.duration - 0.05));
  const line = retime(words, segments);
  lastCard(edit, line);
  const assets = join(page, 'assets');
  const lit = edit.light === false || info.hdr ? '' : light(edit.source), grade = [lit, style.grade].filter(Boolean).join(',');
  cut(edit.source, segments, info, edit.focus, grade, join(assets, 'cut.mp4'), join(assets, 'voice.wav'));
  const timing = moments(edit, line.words, line.duration);
  const { who, cutFiles } = person(edit, line, timing, style, assets, grade);
  const made = build({ dir, out: page, edit, ...line, style, styleDir, brand, kit: KIT, timing, who, cutFiles });
  if (edit.sound !== 'off') addSounds(join(assets, 'voice.wav'), soundsFor(made));
  if (look) {
    // Evenly over the video, plus the moment just after every card has landed.
    const n = 8, even = Array.from({ length: n }, (_, i) => (i + 0.6) * line.duration / n), cards = made.cards.map((c) => Math.min((c.shown ?? c.start) + 0.8, c.end - 0.1));
    const at = [...cards, ...even].reduce((l, t) => (l.some((x) => Math.abs(x - t) < 0.5) || l.length > 15 ? l : [...l, t]), []).sort((x, y) => x - y).map((t) => t.toFixed(2));
    const shots = join(dir, 'look-' + edit.style);
    hyperframes(['snapshot', page, '-o', shots, '--at', ['0', ...at].join(','), '--no-end']);
    console.log(`frames to look at: ${shots}`);
    return;
  }
  const file = join(dir, `reel-${edit.style}${draft ? '-draft' : ''}.mp4`);
  hyperframes(['render', page, '-o', file, '--quality', draft ? 'draft' : 'delivery', '--quiet']);
  save(join(dir, 'timeline.json'), { ...line, ...made, raw: info.duration });
  report(dir, file);
}

/** The cut-out person, made once and kept until the cut changes. */
function person(edit, line, timing, style, assets, grade) {
  const none = { who: null, cutFiles: [] }, note = join(assets, 'person.json');
  if (edit.cutout === false || !canCut()) return none;
  const ranges = cutRanges(timing, style, line.duration).map(([a, b]) => [Math.floor(a * FPS) / FPS, Math.min(line.duration, Math.ceil(b * FPS) / FPS)]);
  const key = JSON.stringify([edit.source, edit.focus.x, edit.focus.y, edit.segments, ranges, style.outline ?? 0, line.duration, grade]);
  if (existsSync(note)) { const old = read(note); if (old.key === key) return old; }
  const cutFiles = [];
  let who = null;
  for (const [i, [from, to]] of ranges.entries()) {
    const file = `person-${i}.webm`, seen = cutOut(join(assets, 'cut.mp4'), from, to, join(assets, file), { outline: style.outline, hyperframes });
    // No clear person in the picture: the style then shows the video as it is.
    if (!seen) return none;
    who ??= seen;
    cutFiles.push({ file, from, to });
  }
  // Nothing needs cutting out, but frames and captions still have to know where the head is.
  if (!ranges.length) {
    const peek = join(assets, 'peek.webm'), at = Math.min(1, line.duration / 3);
    who = cutOut(join(assets, 'cut.mp4'), at, Math.min(line.duration, at + 1), peek, { hyperframes });
    rmSync(peek, { force: true });
  }
  const found = { key, who, cutFiles };
  save(note, found);
  return found;
}

function report(dir, file) {
  const r = verify(file, read(join(dir, 'timeline.json')), read(join(dir, 'edit.json')).language, dir);
  save(join(dir, 'report.json'), r);
  for (const c of r.checks) console.log(`${c.ok === null ? '--  ' : c.ok ? 'ok  ' : 'FAIL'} ${c.name}: ${c.found}`);
  console.log(`\n${file}\nframes to look at: ${r.sheet}`);
  if (r.checks.some((c) => c.ok === false)) process.exitCode = 1;
}

function parts() {
  const has = (c, a) => { try { run(c, a); return true; } catch { return false; } };
  const rows = [
    ['Node 22.19 or newer', Number(process.versions.node.split('.')[0]) >= 22, 'https://nodejs.org'],
    ['FFmpeg', has('ffmpeg', ['-version']) && has('ffprobe', ['-version']), { win32: 'winget install ffmpeg', darwin: 'brew install ffmpeg' }[process.platform] ?? 'sudo apt install ffmpeg'],
    ['whisper.cpp', has('whisper-cli', ['--help']), { win32: 'reel setup', darwin: 'brew install whisper-cpp' }[process.platform] ?? 'https://github.com/ggml-org/whisper.cpp'],
    ['Speech model', Boolean(speechModel()), 'put ggml-small.bin in ~/.reel-studio/models (from huggingface.co/ggerganov/whisper.cpp)'],
    ['Renderer', existsSync(join(MODULES, 'hyperframes')), 'reel setup --yes'],
    ['Browser for the renderer', existsSync(join(MODULES, 'hyperframes')) && has(process.execPath, [join(MODULES, 'hyperframes/bin/hyperframes.mjs'), 'browser', 'path']), 'reel setup --yes'],
    ['Cut-out of the person', canCut(), 'reel setup --yes'],
  ];
  return rows;
}

function doctor() {
  const rows = parts();
  for (const [n, ok, fix] of rows) console.log(`${ok ? 'ok  ' : 'MISSING'} ${n}${ok ? '' : `  ->  ${fix}`}`);
  if (rows.some((r) => !r[1])) process.exitCode = 1;
}

const { values: o, positionals: [cmd, target] } = parseArgs({ allowPositionals: true, options: {
  out: { type: 'string' }, style: { type: 'string' }, look: { type: 'boolean', default: false }, lang: { type: 'string', default: 'auto' }, draft: { type: 'boolean', default: false }, request: { type: 'string' }, long: { type: 'boolean', default: false }, yes: { type: 'boolean', default: false }, help: { type: 'boolean', default: false },
} });
try {
  if (cmd === 'start') await start(target, { ...o, style: o.style ?? 'two-tone' });
  else if (cmd === 'show' && target) show(resolve(target));
  else if (cmd === 'make' && target) make(resolve(target), o);
  else if (cmd === 'pick') console.log(pick(target ?? 'video'));
  else if (cmd === 'setup') {
    const ok = Object.fromEntries(parts().map((r) => [r[0], r[1]]));
    await setup({ ffmpeg: !ok.FFmpeg, whisper: !ok['whisper.cpp'], model: !ok['Speech model'], renderer: !ok.Renderer, browser: !ok['Browser for the renderer'], cutout: !ok['Cut-out of the person'] }, o.yes, KIT);
  }
  else if (cmd === 'styles') for (const s of styles()) console.log(`${s}: ${read(join(KIT, 'styles', s, 'style.json')).for}`);
  else if (cmd === 'things') console.log(readdirSync(join(KIT, 'things')).filter((f) => f.endsWith('.png')).map((f) => f.slice(0, -4)).join(' '));
  else if (cmd === 'doctor') doctor();
  else console.log('reel start                       opens a window to choose the video\nreel start [video] --request <message file>\nreel start <video or link> --style <name> --lang <en|fr|ar|auto> --out <folder>\nreel show <folder>\nreel make <folder> [--style <name>] [--draft | --look]\nreel pick [video|photo]\nreel styles\nreel things\nreel doctor\nreel setup [--yes]');
} catch (e) { console.error(e.message); process.exitCode = 1; }
