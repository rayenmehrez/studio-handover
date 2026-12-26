import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pickCommand, plan, tries } from '../lib/setup.mjs';
import { MODELS } from '../lib/media.mjs';

test('the file window script is valid on this Mac', { skip: process.platform !== 'darwin' }, () => {
  for (const kind of ['video', 'photo'])
    execFileSync('osacompile', ['-o', join(mkdtempSync(join(tmpdir(), 'pick-')), 'a.scpt'), ...pickCommand(kind, 'darwin')[1]]);
});

test('an unknown kind of file is refused', () => assert.throws(() => pickCommand('song', 'darwin'), /video or photo/));

const none = { ffmpeg: false, whisper: false, model: false, renderer: false, browser: false };
const names = (missing, platform) => plan({ ...none, ...missing }, platform, '/kit').jobs.map((j) => j.name);

test('setup covers the renderer and its browser, the renderer first', () =>
  assert.deepEqual(names({ renderer: true, browser: true }, 'darwin'), ['Renderer and free fonts', 'Browser for drawing the video']));

test('npm runs through the shell on Windows, where it is a script', () => {
  const [j] = plan({ ...none, renderer: true }, 'win32', 'C:\\kit').jobs;
  assert.equal(j.shell, true);
  assert.equal(j.cwd, 'C:\\kit');
});

test('what has no installer on this system is said, not skipped', () =>
  assert.match(plan({ ...none, whisper: true, ffmpeg: true }, 'linux', '/kit').byHand.join(' '), /FFmpeg.*whisper\.cpp/));

test('nothing missing means nothing to install', () => assert.deepEqual(names({}, 'darwin'), []));

test("the kit never uses another app's speech model", () =>
  assert.ok(MODELS.every((m) => m.file.includes('.reel-studio') || m.file === process.env.REEL_WHISPER_MODEL)));

test('a download that fails is tried again, and the last error is told', async () => {
  let n = 0;
  await tries(() => { if (++n < 3) throw new Error('cut off'); }, 3, 0);
  assert.equal(n, 3);
  await assert.rejects(tries(() => { throw new Error('no network'); }, 2, 0), /no network/);
});
