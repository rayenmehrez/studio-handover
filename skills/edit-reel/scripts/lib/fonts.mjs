// Thmanyah is the default Arabic font. Its licence allows downloads only from font.thmanyah.com and
// forbids passing the files on. So the kit never ships them or fetches them from elsewhere: it opens
// the official page and installs what the person downloaded there.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const home = (...p) => join(homedir(), ...p);
export const fontDirs = () => [
  home('.reel-studio/fonts'),
  ...({
    darwin: [home('Library/Fonts'), '/Library/Fonts'],
    win32: [join(process.env.LOCALAPPDATA ?? home('AppData/Local'), 'Microsoft/Windows/Fonts'), join(process.env.WINDIR ?? 'C:\\Windows', 'Fonts')],
  }[process.platform] ?? [home('.local/share/fonts'), home('.fonts'), '/usr/share/fonts', '/usr/local/share/fonts']),
];

const WEIGHTS = { light: 300, regular: 400, medium: 500, bold: 700, black: 900 };
const FAMILIES = { display: ['Thmanyah Serif Display', 'thmanyahserifdisplay'], sans: ['Thmanyah Sans', 'thmanyahsans'] };

/** Both families as { display, sans }, or null when either one is not installed. */
export function thmanyah(dirs = fontDirs()) {
  const files = dirs.flatMap((d) => {
    try { return readdirSync(d, { recursive: true }).map((f) => join(d, String(f))); } catch { return []; }
  }).filter((f) => /\.(otf|ttf|woff2?)$/i.test(f));
  const found = {};
  for (const [role, [family, key]] of Object.entries(FAMILIES)) {
    const byWeight = new Map();
    for (const path of files) {
      const name = basename(path).replace(/\.\w+$/, '').toLowerCase().replace(/[^a-z]/g, '');
      const weight = name.startsWith(key) && WEIGHTS[name.slice(key.length) || 'regular'];
      if (weight && !byWeight.has(weight)) byWeight.set(weight, path);
    }
    if (!byWeight.size) return null;
    found[role] = { family, files: [...byWeight].map(([weight, path]) => ({ weight, path })) };
  }
  return found;
}

export const PAGE = 'https://font.thmanyah.com';
export const KEPT = home('.reel-studio/fonts');

/** Copies a Thmanyah download (zip, folder or loose files) out of Downloads. Returns the families, or null. */
export function collect(from = home('Downloads'), to = KEPT) {
  let top = [];
  try { top = readdirSync(from); } catch { return null; }
  const ours = (f) => /thmanyah|ثماني/i.test(f), font = (f) => ours(basename(f)) && /\.(otf|ttf|woff2?)$/i.test(f);
  const keep = (dir) => {
    for (const f of readdirSync(dir, { recursive: true }).map(String).filter(font)) {
      mkdirSync(to, { recursive: true });
      copyFileSync(join(dir, f), join(to, basename(f)));
    }
  };
  for (const f of top.filter(ours)) {
    const path = join(from, f);
    if (font(f)) { mkdirSync(to, { recursive: true }); copyFileSync(path, join(to, f)); }
    else if (/\.zip$/i.test(f)) {
      const tmp = mkdtempSync(join(tmpdir(), 'font-'));
      // tar opens zips on macOS and Windows; Linux needs unzip.
      const r = process.platform === 'linux' ? spawnSync('unzip', ['-qo', path, '-d', tmp]) : spawnSync('tar', ['-xf', path, '-C', tmp]);
      if (r.status === 0) keep(tmp);
      rmSync(tmp, { recursive: true, force: true });
    } else try { keep(path); } catch { /* a file, not a folder */ }
  }
  return thmanyah([to]);
}

/** Opens the official page and waits for the download to land. */
export async function getThmanyah(seconds = 100) {
  if (thmanyah() || collect()) return true;
  const [cmd, args] = { darwin: ['open', [PAGE]], win32: ['cmd', ['/c', 'start', '', PAGE]] }[process.platform] ?? ['xdg-open', [PAGE]];
  spawnSync(cmd, args);
  console.log(`Opened ${PAGE}. Press the download button there; the font is installed from Downloads by itself.`);
  for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
    await new Promise((r) => setTimeout(r, 3000));
    if (collect()) return true;
  }
  return false;
}
