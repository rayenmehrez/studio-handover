// Fetches the creator's own video from a link they paste.
import { createWriteStream, renameSync, rmSync } from 'node:fs';
import { extname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const SOCIAL = /(^|\.)(instagram\.com|tiktok\.com|youtube\.com|youtu\.be|facebook\.com|fb\.watch|x\.com|twitter\.com|snapchat\.com)$/;
export const isLink = (s) => /^[a-z][a-z0-9+.-]+:\/\//i.test(s);

export function directLink(link) {
  const u = new URL(link), local = u.hostname === 'localhost';
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) throw new Error('The link must start with https://');
  if (SOCIAL.test(u.hostname)) throw new Error('That is a link to a post, not to a video file. Send the original file, or a Google Drive or Dropbox link to it. The original also looks better: posts are compressed and may already have captions on them.');
  if (u.hostname === 'drive.google.com') {
    const id = /\/d\/([\w-]+)/.exec(u.pathname)?.[1] ?? u.searchParams.get('id');
    if (!id || u.pathname.includes('/folders/')) throw new Error('That Google Drive link is not to one file. Open the video in Drive and copy its own link.');
    return `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
  }
  if (/(^|\.)dropbox\.com$/.test(u.hostname)) u.searchParams.set('dl', '1');
  return u.href;
}

export async function download(link, dir) {
  const res = await fetch(directLink(link), { redirect: 'follow' });
  if (!res.ok) throw new Error(`The link did not open (${res.status}). Check that anyone with the link can view it.`);
  if (/text\/html/.test(res.headers.get('content-type') ?? '')) throw new Error('The link opens a web page, not a video. Check that anyone with the link can view the file.');
  const name = /filename="?([^";]+)/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? new URL(link).pathname;
  const ext = /^\.(mp4|mov|m4v|webm|mkv)$/i.test(extname(name)) ? extname(name).toLowerCase() : '.mp4';
  const file = join(dir, 'raw' + ext), part = file + '.part';
  try { await pipeline(Readable.fromWeb(res.body), createWriteStream(part)); renameSync(part, file); } finally { rmSync(part, { force: true }); }
  return file;
}
