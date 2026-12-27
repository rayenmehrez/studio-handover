// Where the renderer and the fonts are installed: beside the kit, or in the person's own folder when the kit's folder is replaced on updates.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const beside = join(dirname(dirname(fileURLToPath(import.meta.url))), 'node_modules');
export const HOME = join(homedir(), '.reel-studio', 'kit');
export const MODULES = existsSync(join(beside, 'hyperframes')) ? beside : join(HOME, 'node_modules');

/** The small programs this kit downloads by itself. */
export const BIN = join(homedir(), '.reel-studio', 'bin');

// An app that was opened from the Dock or the Start menu does not see what was just installed, so the usual places are added here.
const places = [BIN, ...(process.platform === 'win32'
  ? [join(process.env.LOCALAPPDATA ?? homedir(), 'Microsoft', 'WinGet', 'Links')]
  : ['/opt/homebrew/bin', '/usr/local/bin'])].filter((d) => existsSync(d));
const have = (process.env.PATH ?? '').split(delimiter);
process.env.PATH = [...have, ...places.filter((d) => !have.includes(d))].join(delimiter);
