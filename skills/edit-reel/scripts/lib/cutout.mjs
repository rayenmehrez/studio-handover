// Cuts the person out of the picture, so words and paper can go behind them.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { FPS, H, W, run } from './media.mjs';

const CACHE = join(homedir(), '.cache', 'hyperframes');
const holds = (dir, name) => existsSync(dir) && readdirSync(dir, { recursive: true }).some((f) => String(f).endsWith(name));

/** The renderer fetches its cut-out model once. Nothing is downloaded here without the setup the person agreed to. */
export const canCut = () => holds(join(CACHE, 'background-removal'), '.onnx') && holds(join(CACHE, 'optional'), join('onnxruntime-node', 'package.json'));

/**
 * A see-through video of the person for one stretch of the cut.
 * The shape is found on a small, half-speed copy (four times quicker), then used on the full picture.
 */
export function cutOut(cut, from, to, file, { outline = 0, colour = 'white', hyperframes }) {
  const tmp = file + '.tmp';
  mkdirSync(tmp, { recursive: true });
  const small = join(tmp, 's.mp4'), mask = join(tmp, 's.webm'), t = (to - from).toFixed(3);
  try {
    run('ffmpeg', ['-v', 'error', '-y', '-ss', from.toFixed(3), '-t', t, '-i', cut, '-an', '-vf', 'fps=15,scale=540:960', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', small]);
    hyperframes(['remove-background', small, '-o', mask, '--quality', 'fast']);
    const who = measure(mask);
    if (!who) return null;
    const soft = `alphaextract,format=gray,minterpolate=fps=${FPS}:mi_mode=blend,scale=${W}:${H}:flags=bicubic,gblur=sigma=2,lutyuv=y='clip((val-96)*2.3,0,255)'`;
    const person = outline
      ? `[1:v]${soft},drawbox=x=0:y=0:w=${outline + 4}:h=ih:color=black:t=fill,drawbox=x=iw-${outline + 4}:y=0:w=${outline + 4}:h=ih:color=black:t=fill,split[a][b];[b]gblur=sigma=${(outline * 0.62).toFixed(1)},lutyuv=y='clip((val-34)*7,0,255)'[o];[0:v]fps=${FPS},format=gbrp[c];[c][a]alphamerge[p];color=${colour}:s=${W}x${H}:r=${FPS},format=gbrp[w];[w][p]overlay=shortest=1:format=gbrp[wp];[wp][o]alphamerge,format=yuva420p[v]`
      : `[1:v]${soft}[a];[0:v]fps=${FPS}[c];[c][a]alphamerge,format=yuva420p[v]`;
    run('ffmpeg', ['-v', 'error', '-y', '-ss', from.toFixed(3), '-t', t, '-i', cut, '-c:v', 'libvpx-vp9', '-i', mask, '-filter_complex', person, '-map', '[v]', '-an',
      '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1', '-crf', '20', '-b:v', '0', '-g', String(FPS), '-auto-alt-ref', '0', '-metadata:s:v:0', 'alpha_mode=1', file]);
    return who;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/** Where the head is: top of the hair, middle, and width, in the 1080 by 1920 picture. Null when there is no clear person. */
function measure(mask) {
  const w = 54, h = 96;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-c:v', 'libvpx-vp9', '-i', mask, '-vf', `alphaextract,format=gray,fps=4,scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 28 });
  const b = r.stdout, tops = [], mids = [], wides = [];
  for (let f = 0; f + w * h <= b.length; f += w * h) {
    const row = (y) => { let n = 0, sum = 0, lo = w, hi = 0; for (let x = 0; x < w; x++) if (b[f + y * w + x] > 127) { n++; sum += x; lo = Math.min(lo, x); hi = Math.max(hi, x); } return { n, mid: sum / n, wide: hi - lo + 1 }; };
    let top = 0;
    while (top < h && row(top).n < 3) top++;
    if (top > h * 0.75) continue;
    const head = Array.from({ length: 12 }, (_, i) => row(Math.min(h - 1, top + 5 + i))).filter((x) => x.n);
    if (!head.length) continue;
    tops.push(top); mids.push(median(head.map((x) => x.mid))); wides.push(median(head.map((x) => x.wide)));
  }
  if (tops.length < Math.max(1, (b.length / (w * h)) * 0.6)) return null;
  const wide = median(wides);
  if (wide > w * 0.92) return null;
  return { crown: Math.round(median(tops) / h * H), middle: (median(mids) + 0.5) / w, head: Math.round(wide / w * W) };
}
const median = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];
