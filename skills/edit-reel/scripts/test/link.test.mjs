import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { directLink, download } from '../lib/link.mjs';

test('share links become links to the file itself', () => {
  const id = '1AbC_dEf-GhIjKlMnOpQrStUvWx';
  const drive = `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
  assert.equal(directLink(`https://drive.google.com/file/d/${id}/view?usp=sharing`), drive);
  assert.equal(directLink(`https://drive.google.com/open?id=${id}`), drive);
  assert.equal(directLink('https://www.dropbox.com/scl/fi/abc/raw.mov?rlkey=k1&dl=0'), 'https://www.dropbox.com/scl/fi/abc/raw.mov?rlkey=k1&dl=1');
  assert.equal(directLink('https://files.example.com/raw.mp4'), 'https://files.example.com/raw.mp4');
});

test('a link to a social post explains what to send instead', () => {
  for (const u of ['https://www.instagram.com/reel/abc/', 'https://vm.tiktok.com/x', 'https://youtu.be/x', 'https://www.youtube.com/watch?v=x'])
    assert.throws(() => directLink(u), /original file/);
});

test('plain http and other kinds of link are refused', () => {
  assert.throws(() => directLink('http://example.com/a.mp4'), /https/);
  assert.throws(() => directLink('file:///etc/passwd'), /https/);
});

test('a video is saved, and a web page in its place is refused without leaving a file', async () => {
  const s = createServer((q, r) => {
    if (q.url === '/page') { r.setHeader('content-type', 'text/html'); r.end('<html>'); }
    else if (q.url === '/gone') { r.statusCode = 404; r.end(); }
    else { r.setHeader('content-type', 'video/mp4'); r.end('movie-bytes'); }
  }).listen(0);
  await new Promise((ok) => s.once('listening', ok));
  const base = `http://localhost:${s.address().port}`, dir = mkdtempSync(join(tmpdir(), 'link-'));
  try {
    assert.equal(readFileSync(await download(`${base}/raw.mp4`, dir), 'utf8'), 'movie-bytes');
    await assert.rejects(download(`${base}/page`, dir), /web page/);
    await assert.rejects(download(`${base}/gone`, dir), /404/);
    assert.deepEqual(readdirSync(dir), ['raw.mp4']);
  } finally { s.close(); }
});
