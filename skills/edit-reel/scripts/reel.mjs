#!/usr/bin/env node
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { findSpeech, planSegments, retime, wordsFromWhisper } from './lib/edit.mjs';
import { FPS, cut, probe, run, speechModel, transcribe, voice } from './lib/media.mjs';
import { download, isLink } from './lib/link.mjs';
import { pick, setup } from './lib/setup.mjs';
import { build } from './lib/build.mjs';
import { PAGE, collect, getThmanyah, thmanyah } from './lib/fonts.mjs';
import { verify } from './lib/verify.mjs';

const KIT = dirname(fileURLToPath(import.meta.url));
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const save = (f, d) => writeFileSync(f, JSON.stringify(d, null, 2) + '\n');
const styles = () => readdirSync(join(KIT, 'styles')).filter((s) => existsSync(join(KIT, 'styles', s, 'style.json')));
const hyperframes = (args) => {
  // The renderer's usage reporting stays off: a buyer's videos are nobody else's business.
  Object.assign(process.env, { HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1' });
  return run(process.execPath, [join(KIT, 'node_modules/hyperframes/bin/hyperframes.mjs'), ...args]);
};

async function start(video, { out, style, lang }) {
  if (!styles().includes(style)) throw new Error(`No style called "${style}". Choose from: ${styles().join(', ')}`);
  const linked = isLink(video);
  const home = join(homedir(), process.platform === 'darwin' ? 'Movies' : 'Videos', 'Reel Studio');
  const dir = out ? resolve(out) : join(home, linked ? `reel-${Date.now()}` : basename(video, extname(video)));
  if (existsSync(join(dir, 'edit.json'))) throw new Error(`${dir} already has an edit. Choose another folder with --out.`);
  mkdirSync(dir, { recursive: true });
  const src = linked ? await download(video, dir) : resolve(video);
  const info = probe(src);
  const { samples, rate } = voice(src, join(dir, 'voice.wav'));
  const speech = findSpeech(samples, rate);
  if (!speech.length) throw new Error('No speech found in this video.');
  const { json, language } = transcribe(join(dir, 'voice.wav'), lang, join(dir, 'whisper'));
  // Short gaps between words pin the word times; only longer ones are cut.
  const words = wordsFromWhisper(json, findSpeech(samples, rate, { minSilence: 0.1, minSpeech: 0.04 }));
  const segments = planSegments(words, speech, info.duration);
  save(join(dir, 'transcript.json'), words);
  save(join(dir, 'edit.json'), { source: src, style, language, focus: { x: 0.5, y: 0.5 }, title: { text: '', until: null }, keywords: [], cards: [], segments });
  if (!existsSync(join(dir, 'brand.json'))) save(join(dir, 'brand.json'), { colors: {}, handle: '', logo: '' });
  show(dir);
}

function show(dir) {
  const edit = read(join(dir, 'edit.json')), words = read(join(dir, 'transcript.json'));
  console.log(`${dir}\nstyle ${edit.style}, language ${edit.language}\n`);
  for (const s of edit.segments) {
    const own = words.filter((w) => (w.start + w.end) / 2 >= s.start && (w.start + w.end) / 2 <= s.end);
    console.log(`${s.keep ? 'KEEP' : 'cut '} ${s.id} ${s.start.toFixed(2)}-${s.end.toFixed(2)} ${s.why ? `(${s.why}) ` : ''}${own.map((w) => `${w.id}:${w.text}`).join(' ')}`);
  }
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
  const assets = join(page, 'assets');
  cut(edit.source, segments, info, edit.focus, style.grade, join(assets, 'cut.mp4'), join(assets, 'voice.wav'));
  const made = build({ dir, out: page, edit, ...line, style, styleDir, brand, kit: KIT });
  if (made.arabicFont) console.log(made.arabicFont === 'Thmanyah' ? 'Arabic font: Thmanyah' : `Arabic font: ${made.arabicFont}. Thmanyah is not installed. Run: reel font`);
  if (look) {
    const n = 8, at = Array.from({ length: n }, (_, i) => ((i + 0.6) * line.duration / n).toFixed(2));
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

function report(dir, file) {
  const r = verify(file, read(join(dir, 'timeline.json')), read(join(dir, 'edit.json')).language, dir);
  save(join(dir, 'report.json'), r);
  for (const c of r.checks) console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.name}: ${c.found}`);
  console.log(`\n${file}\nframes to look at: ${r.sheet}`);
  if (r.checks.some((c) => !c.ok)) process.exitCode = 1;
}

// The renderer prints the path of the browser it would use.
function browser() {
  try { return existsSync(hyperframes(['browser', 'path']).stdout.trim().split('\n').at(-1)); } catch { return false; }
}

function parts() {
  const has = (c, a) => { try { run(c, a); return true; } catch { return false; } };
  const rows = [
    ['Node 22.19 or newer', process.versions.node.localeCompare('22.19.0', 'en', { numeric: true }) >= 0, 'https://nodejs.org'],
    ['FFmpeg', has('ffmpeg', ['-version']) && has('ffprobe', ['-version']), { win32: 'winget install ffmpeg', darwin: 'brew install ffmpeg' }[process.platform] ?? 'sudo apt install ffmpeg'],
    ['whisper.cpp', has('whisper-cli', ['--help']), process.platform === 'darwin' ? 'brew install whisper-cpp' : 'https://github.com/ggml-org/whisper.cpp'],
    ['Speech model', Boolean(speechModel()), 'put ggml-small.bin in ~/.reel-studio/models (from huggingface.co/ggerganov/whisper.cpp)'],
    ['Renderer', existsSync(join(KIT, 'node_modules/hyperframes')), 'reel setup --yes'],
    ['Browser for the renderer', browser(), 'reel setup --yes'],
  ];
  return rows;
}

function doctor() {
  const rows = parts();
  for (const [n, ok, fix] of rows) console.log(`${ok ? 'ok  ' : 'MISSING'} ${n}${ok ? '' : `  ->  ${fix}`}`);
  console.log(thmanyah() || collect() ? 'ok   Thmanyah, for Arabic' : 'TO ADD Thmanyah, for Arabic  ->  reel font');
  if (rows.some((r) => !r[1])) process.exitCode = 1;
}

const { values: o, positionals: [cmd, target] } = parseArgs({ allowPositionals: true, options: {
  out: { type: 'string' }, style: { type: 'string' }, look: { type: 'boolean', default: false }, lang: { type: 'string', default: 'auto' }, draft: { type: 'boolean', default: false }, yes: { type: 'boolean', default: false },
} });
try {
  if (cmd === 'start') await start(target ?? pick('video'), { ...o, style: o.style ?? 'clean-talk' });
  else if (cmd === 'show' && target) show(resolve(target));
  else if (cmd === 'make' && target) make(resolve(target), o);
  else if (cmd === 'pick') console.log(pick(target ?? 'video'));
  else if (cmd === 'setup') {
    const ok = Object.fromEntries(parts().map((r) => [r[0], r[1]]));
    await setup({ ffmpeg: !ok.FFmpeg, whisper: !ok['whisper.cpp'], model: !ok['Speech model'], renderer: !ok.Renderer, browser: !ok['Browser for the renderer'] }, o.yes, KIT);
  }
  else if (cmd === 'font') console.log(await getThmanyah() ? 'Thmanyah is installed. Arabic uses it from now on.' : `Not there yet. After the download from ${PAGE}, run: reel font`);
  else if (cmd === 'styles') for (const s of styles()) console.log(`${s}: ${read(join(KIT, 'styles', s, 'style.json')).for}`);
  else if (cmd === 'doctor') doctor();
  else console.log('reel start                       opens a window to choose the video\nreel start <video or link> --style <name> --lang <en|fr|ar|auto> --out <folder>\nreel show <folder>\nreel make <folder> [--style <name>] [--draft | --look]\nreel pick [video|photo]\nreel font                        installs Thmanyah for Arabic\nreel styles\nreel doctor\nreel setup [--yes]');
} catch (e) { console.error(e.message); process.exitCode = 1; }
