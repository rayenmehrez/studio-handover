// The parts that touch the person's computer: the file window and the one-time setup.
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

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

/** What has to be installed on this system, in order, and what the person has to install by hand. */
export function plan(missing, platform, kit) {
  const mac = platform === 'darwin', win = platform === 'win32', jobs = [], byHand = [];
  const brew = (name, id) => jobs.push({ name, cmd: 'brew', args: ['install', id] });
  if (missing.ffmpeg) {
    if (mac) brew('FFmpeg', 'ffmpeg');
    else if (win) jobs.push({ name: 'FFmpeg', cmd: 'winget', args: ['install', '--id', 'Gyan.FFmpeg', '-e'] });
    else byHand.push('FFmpeg, with the package manager of this Linux (sudo apt install ffmpeg)');
  }
  if (missing.whisper) {
    if (mac) brew('whisper.cpp', 'whisper-cpp');
    else byHand.push('whisper.cpp, from https://github.com/ggml-org/whisper.cpp/releases');
  }
  // npm is a script on Windows, which only the shell can start.
  if (missing.renderer) jobs.push({ name: 'Renderer and free fonts', cmd: 'npm', args: ['ci', '--omit=dev', '--no-audit', '--no-fund'], cwd: kit, shell: win });
  if (missing.browser) jobs.push({ name: 'Browser for drawing the video', cmd: process.execPath, args: [join(kit, 'node_modules/hyperframes/bin/hyperframes.mjs'), 'browser', 'ensure'] });
  if (missing.model) jobs.push({ name: 'Speech model, 488 MB' });
  return { jobs, byHand };
}

/** Home connections drop. Try a download again before giving up; what already arrived is kept by npm. */
export async function tries(job, n = 4, wait = 5000) {
  for (let i = 1; ; i++) {
    try { return await job(); } catch (e) {
      if (i >= n || e.final) throw e;
      console.log(`${e.message} Trying again (${i + 1} of ${n}).`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}

/** Installs what is missing. Prints the plan only, unless go is true. */
export async function setup(missing, go, kit) {
  const { jobs, byHand } = plan(missing, process.platform, kit);
  for (const b of byHand) console.log(`By hand: ${b}`);
  if (!jobs.length) return console.log(byHand.length ? 'Nothing else to install.' : 'Everything is installed.');
  for (const { name, cmd, args, ...opts } of jobs) {
    console.log(`${go ? 'Installing' : 'Will install'} ${name}${cmd ? '' : ` from ${MODEL.url}`}`);
    if (!go) continue;
    await tries(async () => {
      if (!cmd) return model();
      const r = spawnSync(cmd, args, { stdio: 'inherit', env: { ...process.env, HYPERFRAMES_NO_TELEMETRY: '1', DO_NOT_TRACK: '1' }, ...opts });
      const missing = cmd === 'brew' ? 'Homebrew is needed first: https://brew.sh' : cmd === 'winget' ? 'winget is needed first. It comes with "App Installer" in the Microsoft Store.' : `${cmd} was not found.`;
      if (r.error?.code === 'ENOENT') throw Object.assign(new Error(missing), { final: true });
      if (r.status !== 0) throw new Error(`${name} did not install.`);
    });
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
