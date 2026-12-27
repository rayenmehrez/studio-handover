// Everything that calls ffmpeg, ffprobe or whisper.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const FPS = 30, W = 1080, H = 1920;

export function run(cmd, args, { ok = [0] } = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.error?.code === 'ENOENT') throw new Error(`${cmd} is not installed. Run: node reel.mjs doctor`);
  if (r.error) throw r.error;
  if (!ok.includes(r.status)) throw new Error(`${cmd} failed:\n${(r.stderr || r.stdout).trim().split('\n').slice(-12).join('\n')}`);
  return r;
}

export function probe(file) {
  const j = JSON.parse(run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file]).stdout);
  const v = j.streams.find((s) => s.codec_type === 'video'), a = j.streams.find((s) => s.codec_type === 'audio');
  if (!v) throw new Error('This file has no picture.');
  if (!a) throw new Error('This file has no sound, so there is no voice to edit by.');
  const turn = Math.abs(v.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? 0) % 180 === 90;
  const [n, d] = v.avg_frame_rate.split('/').map(Number);
  return {
    duration: Number(j.format.duration), width: turn ? v.height : v.width, height: turn ? v.width : v.height,
    fps: n / d, hdr: ['arib-std-b67', 'smpte2084'].includes(v.color_transfer), rate: Number(a.sample_rate),
  };
}

/** Mono samples of the voice, for finding speech. Also leaves a wav for the transcriber. */
export function voice(file, wav) {
  run('ffmpeg', ['-v', 'error', '-y', '-i', file, '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  const b = readFileSync(wav), at = b.indexOf('data') + 8;
  const out = new Float32Array((b.length - at) >> 1);
  for (let i = 0; i < out.length; i++) out[i] = b.readInt16LE(at + i * 2) / 32768;
  return { samples: out, rate: 16000 };
}

const MODELS = [
  process.env.REEL_WHISPER_MODEL && { file: process.env.REEL_WHISPER_MODEL, dtw: process.env.REEL_WHISPER_DTW || 'small' },
  { file: join(homedir(), '.reel-studio/models/ggml-large-v3-turbo-q5_0.bin'), dtw: 'large.v3.turbo' },
  { file: join(homedir(), '.reel-studio/models/ggml-small.bin'), dtw: 'small' },
  { file: join(homedir(), 'Library/Application Support/openscreen/stt-models/whisper-ggml/ggml-small-q8_0.bin'), dtw: 'small' },
].filter(Boolean);
export const speechModel = () => MODELS.find((m) => existsSync(m.file));

export function transcribe(wav, lang, outBase) {
  const m = speechModel();
  if (!m) throw new Error('No speech model found. Run: node reel.mjs doctor');
  run('whisper-cli', ['-m', m.file, '-l', lang, '-f', wav, '-ml', '1', '-sow', '-ojf', '-nfa', '-dtw', m.dtw, '-of', outBase, '-np']);
  // Arabic letters can be split across tokens, so the file is not always clean UTF-8.
  const json = JSON.parse(new TextDecoder('utf-8').decode(readFileSync(outBase + '.json')));
  rmSync(outBase + '.json');
  return { json, language: json.result?.language ?? lang };
}

// FFmpeg 7 renamed the option that reads a filter from a file. Versions 5 and 6 are still common on Linux.
const ffmpegMajor = () => Number(/^ffmpeg version n?(\d+)\./.exec(run('ffmpeg', ['-version']).stdout)?.[1] ?? 99);

/** Dull or dark footage gets a little light and colour by itself. Good footage is left as it is. */
export function light(file) {
  const log = run('ffmpeg', ['-v', 'error', '-i', file, '-an', '-vf', 'fps=1/3,scale=180:-2,format=yuv420p,signalstats,metadata=print:file=-', '-f', 'null', '-']).stdout;
  const mid = (k) => { const l = [...log.matchAll(new RegExp(`signalstats\\.${k}=([\\d.]+)`, 'g'))].map((m) => Number(m[1])).sort((a, b) => a - b); return l[l.length >> 1]; };
  const y = mid('YAVG'), sat = mid('SATAVG');
  if (y === undefined) return '';
  const gamma = y < 100 ? Math.min(1.4, 1 + (108 - y) / 130) : 1, colour = sat < 14 ? Math.min(1.35, 1 + (16 - sat) / 28) : 1;
  return gamma === 1 && colour === 1 ? '' : `eq=gamma=${gamma.toFixed(2)}:saturation=${colour.toFixed(2)}:contrast=${colour > 1 ? 1.05 : 1}`;
}

/** Kept segments joined, framed to 9:16, with the voice levelled for social. */
export function cut(source, segments, info, focus, grade, video, audio) {
  const kept = segments.filter((s) => s.keep), f = [], pads = [];
  const hdr = info.hdr ? 'zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,' : '';
  const frame = `${hdr}scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}:(iw-ow)*${focus.x}:(ih-oh)*${focus.y},setsar=1,${grade ? grade + ',' : ''}format=yuv420p`;
  f.push(`[0:v]fps=${FPS},split=${kept.length}${kept.map((_, i) => `[a${i}]`).join('')}`);
  f.push(`[0:a:0]aresample=48000,highpass=f=70,asplit=${kept.length}${kept.map((_, i) => `[b${i}]`).join('')}`);
  kept.forEach((s, i) => {
    const d = s.end - s.start;
    f.push(`[a${i}]trim=${s.start}:${s.end},setpts=PTS-STARTPTS[v${i}]`);
    f.push(`[b${i}]atrim=${s.start}:${s.end},asetpts=PTS-STARTPTS,afade=t=in:d=0.01,afade=t=out:st=${(d - 0.012).toFixed(3)}:d=0.012[s${i}]`);
    pads.push(`[v${i}][s${i}]`);
  });
  f.push(`${pads.join('')}concat=n=${kept.length}:v=1:a=1[vj][aj]`, `[vj]${frame}[v]`);
  const script = video + '.filter.txt', rough = audio + '.rough.wav';
  writeFileSync(script, f.join(';\n'));
  run('ffmpeg', ['-v', 'error', '-y', '-i', source, ffmpegMajor() < 7 ? '-filter_complex_script' : '-/filter_complex', script,
    '-map', '[v]', '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-g', String(FPS), '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', video,
    '-map', '[aj]', '-ac', '1', '-c:a', 'pcm_s16le', rough]);
  const soft = 'acompressor=threshold=-20dB:ratio=2.5:attack=8:release=120';
  const loud = loudness(rough, soft);
  run('ffmpeg', ['-v', 'error', '-y', '-i', rough, '-af', `${soft},volume=${(-14.5 - loud.lufs).toFixed(2)}dB,alimiter=limit=0.8:level=false`, '-ac', '2', audio]);
  rmSync(script); rmSync(rough);
}

export function loudness(file, before) {
  const log = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af', `${before ? before + ',' : ''}ebur128=peak=true`, '-f', 'null', '-']).stderr;
  const tail = log.slice(log.lastIndexOf('Summary:'));
  return { lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(tail)[1]), peak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(tail)[1]) };
}
