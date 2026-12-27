// The parts that touch the person's computer: the file window and the one-time setup.
import { createHash } from 'node:crypto';
import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { BIN, HOME, MODULES } from './modules.mjs';

const KINDS = {
  video: { ask: 'Choose the video to edit', mac: 'public.movie', win: 'Videos|*.mp4;*.mov;*.m4v;*.webm;*.mkv' },
  photo: { ask: 'Choose a photo', mac: 'public.image', win: 'Photos|*.jpg;*.jpeg;*.png;*.webp' },
};

export function pickCommand(kind, platform = process.platform) {
  const k = KINDS[kind];
  if (!k) throw new Error(`Choose video or photo, not "${kind}".`);
  if (platform === 'darwin') return ['osascript', ['-e', 'activate', '-e', `POSIX path of (choose file with prompt "${k.ask}" of type {"${k.mac}"})`]];
  if (platform === 'win32') return ['powershell', ['-NoProfile', '-STA', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.OpenFileDialog; $d.Title='${k.ask}'; $d.Filter='${k.win}'; if($d.ShowDialog() -eq 'OK'){$d.FileName}else{exit 1}`]];
  throw new Error('Give the path of the file instead: reel start <video>');
}

export function pick(kind) {
  const r = spawnSync(...pickCommand(kind), { encoding: 'utf8' });
  const file = r.stdout?.trim();
  if (r.status !== 0 || !file) throw new Error('No file was chosen.');
  return file;
}

const MODEL = { url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin', bytes: 487601967 };

// The official Windows build. The SHA-256 was read from the file itself when this version was chosen.
const WHISPER = { url: 'https://github.com/ggml-org/whisper.cpp/releases/download/v1.8.2/whisper-bin-x64.zip', sha: 'b1514ebc099765e39fa37eb780b92a140a94c86bb0b3b3d98226b38825979732' };

/** Installs what is missing. Prints the plan only, unless go is true. */
export async function setup(missing, go, kit) {
  const mac = process.platform === 'darwin', win = process.platform === 'win32', jobs = [];
  if (missing.ffmpeg && !mac && !win) console.log('By hand: FFmpeg, with the package manager of this Linux (sudo apt install ffmpeg)');
  if (missing.ffmpeg && (mac || win)) jobs.push(mac ? ['FFmpeg', 'brew', ['install', 'ffmpeg']] : ['FFmpeg', 'winget', ['install', '--id', 'Gyan.FFmpeg', '-e']]);
  if (missing.whisper && mac) jobs.push(['whisper.cpp', 'brew', ['install', 'whisper-cpp']]);
  if (missing.whisper && win) jobs.push(['whisper.cpp, 4 MB', null, WHISPER.url, whisperForWindows]);
  if (missing.whisper && !mac && !win) console.log('By hand: whisper.cpp, from https://github.com/ggml-org/whisper.cpp/releases');
  if (missing.renderer) jobs.push(['the renderer and the free fonts, about 150 MB', win ? 'npm.cmd' : 'npm', ['ci', '--no-audit', '--no-fund', '--prefix', HOME]]);
  if (missing.browser || missing.renderer) jobs.push(['the browser that draws the video, if there is none yet', process.execPath, [null, 'browser', 'ensure']]);
  if (missing.model) jobs.push(['Speech model, 488 MB', null, MODEL.url, model]);
  // The renderer fetches the model itself the first time it is used, so one small picture is enough.
  if (missing.cutout) jobs.push(['the part that cuts the person out of the picture, about 200 MB', process.execPath, [null, 'remove-background', join(kit, 'things', 'heart.png'), '-o', join(tmpdir(), `reel-cutout-${process.pid}.png`)]]);
  if (!jobs.length) return console.log('Everything is installed.');
  for (const [name, cmd, args, own] of jobs) {
    // Known only once the renderer is there.
    if (cmd && args[0] === null) args[0] = join(existsSync(join(MODULES, 'hyperframes')) ? MODULES : join(HOME, 'node_modules'), 'hyperframes/bin/hyperframes.mjs');
    console.log(`${go ? 'Installing' : 'Will install'} ${name}${own ? ` from ${args}` : cmd === process.execPath ? '' : `: ${cmd} ${args.join(' ')}`}`);
    if (!go) continue;
    if (cmd) {
      if (/^npm/.test(cmd)) { mkdirSync(HOME, { recursive: true }); for (const f of ['package.json', 'package-lock.json']) copyFileSync(join(kit, f), join(HOME, f)); }
      const r = spawnSync(cmd, cmd === 'npm.cmd' ? args.map((a) => (/\s/.test(a) ? `"${a}"` : a)) : args, { stdio: 'inherit', shell: cmd === 'npm.cmd', env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1' } });
      if (r.error?.code === 'ENOENT') throw new Error(cmd === 'brew' ? 'Homebrew is needed first. Download the .pkg installer from https://github.com/Homebrew/brew/releases/latest and open it.' : 'winget is needed first. It comes with "App Installer" in the Microsoft Store.');
      if (r.status !== 0) throw new Error(`${name} did not install.`);
    } else await own();
  }
  if (!go) console.log('\nNothing was installed. Run: reel setup --yes');
}

async function model() {
  const dir = join(homedir(), '.reel-studio/models'), file = join(dir, 'ggml-small.bin'), part = file + '.part';
  if (existsSync(file)) return;
  mkdirSync(dir, { recursive: true });
  const res = await fetch(MODEL.url);
  if (!res.ok) throw new Error(`The speech model did not download (${res.status}).`);
  // The host states the file's SHA-256; a cut-off or altered download is thrown away.
  const want = (await fetch(MODEL.url, { method: 'HEAD', redirect: 'manual' })).headers.get('x-linked-etag')?.replace(/"/g, '');
  try {
    await pipeline(Readable.fromWeb(res.body), createWriteStream(part));
    const hash = createHash('sha256');
    await pipeline(createReadStream(part), hash);
    if (want && hash.digest('hex') !== want) throw new Error('The speech model arrived damaged. Run setup again.');
    renameSync(part, file);
  } finally { rmSync(part, { force: true }); }
}

async function whisperForWindows() {
  mkdirSync(BIN, { recursive: true });
  const zip = join(BIN, 'whisper.zip');
  try {
    const res = await fetch(WHISPER.url);
    if (!res.ok) throw new Error(`whisper.cpp did not download (${res.status}).`);
    const data = Buffer.from(await res.arrayBuffer());
    if (createHash('sha256').update(data).digest('hex') !== WHISPER.sha) throw new Error('whisper.cpp arrived damaged. Run setup again.');
    writeFileSync(zip, data);
    // tar comes with Windows 10 and newer, and opens zip files too.
    const r = spawnSync('tar', ['-xf', zip, '-C', BIN, '--strip-components', '1'], { stdio: 'inherit' });
    if (r.status !== 0) throw new Error('whisper.cpp could not be unpacked.');
  } finally { rmSync(zip, { force: true }); }
}
