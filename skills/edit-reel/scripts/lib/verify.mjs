// Checks the finished file itself, not the plan it was made from.
import { join } from 'node:path';
import { rmSync } from 'node:fs';
import { findSpeech, wordsFromWhisper } from './edit.mjs';
import { H, W, loudness, probe, run, speechModel, transcribe, voice } from './media.mjs';

const plain = (t) => t.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

export function verify(file, line, language, dir) {
  const info = probe(file), checks = [];
  const add = (name, ok, found) => checks.push({ name, ok, found });
  add('Size', info.width === W && info.height === H, `${info.width}x${info.height} at ${info.fps} fps`);
  add('Length', Math.abs(info.duration - line.duration) < 0.1, `${info.duration.toFixed(2)} s, planned ${line.duration.toFixed(2)} s, raw ${line.raw.toFixed(2)} s`);
  const l = loudness(file);
  add('Loudness', l.lufs > -16.5 && l.lufs < -12.5 && l.peak <= -0.9, `${l.lufs} LUFS, peak ${l.peak} dB`);
  const black = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vf', 'blackdetect=d=0.05:pix_th=0.06', '-an', '-f', 'null', '-']).stderr.match(/black_start/g);
  add('No black frames', !black, black ? `${black.length} black stretches` : 'none');
  const wav = join(dir, 'check.wav'), { samples, rate } = voice(file, wav), speech = findSpeech(samples, rate);
  const gaps = speech.slice(1).map((s, i) => s.start - speech[i].end);
  const gap = Math.max(0, ...gaps, speech[0]?.start ?? 9);
  add('No long silence', gap < 0.7, `longest ${gap.toFixed(2)} s`);
  // Listen to the finished file again and compare when each word is heard with when it is shown.
  if (!speechModel()) { rmSync(wav); add('Captions on the voice', null, 'not checked, the speech model is missing'); return { checks, sheet: frames(file, info, dir) }; }
  const heard = wordsFromWhisper(transcribe(wav, language, join(dir, 'check')).json, findSpeech(samples, rate, { minSilence: 0.1, minSpeech: 0.04 }));
  rmSync(wav);
  const off = [];
  let from = 0;
  for (const w of line.words) {
    const i = heard.findIndex((h, n) => n >= from && n < from + 6 && plain(h.text) === plain(w.text));
    if (i < 0) continue;
    off.push(Math.abs(heard[i].start - w.start)); from = i + 1;
  }
  off.sort((a, b) => a - b);
  const p90 = off[Math.floor(off.length * 0.9)] ?? 9;
  add('Captions on the voice', off.length >= line.words.length * 0.5 && p90 < 0.25, `${off.length} of ${line.words.length} words matched, 9 in 10 within ${p90.toFixed(2)} s`);
  return { checks, sheet: frames(file, info, dir) };
}

function frames(file, info, dir) {
  const sheet = join(dir, 'frames.jpg');
  run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-vf', `fps=12/${info.duration},scale=360:-1,tile=6x2:padding=8`, '-frames:v', '1', '-q:v', '3', sheet]);
  return sheet;
}
