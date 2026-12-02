// CHAINWORD's hand-in program (Node 22, standard library only): it copies this
// repository's game/ and screenshots/ beside it into /output and writes
// /output/dossier.json with the vendored make.fun dossier library, so the
// gate scorer can check the entry byte for byte. Outside the grader,
// MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps for this bounty (reference/gate.json): only
// text_max_bytes shapes the dossier's bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than
// 993 files in game/ or 48 MiB of game files in all, or a path under game/
// over 1000 bytes; game/ counts beside /output's own 1000-entry cap).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

/**
 * Every refusal buildDossier would make of the entry in `dir`, one line each.
 * buildDossier itself stops at the first, so this walks the tree again and
 * lists them all, to make a local run the place where a refusal is read.
 */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  const walk = (path: string, rel: string, counts: { entries: number; bytes: number }): void => {
    let entries;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${rel || 'game/'} cannot be read`);
      return;
    }
    for (const entry of entries) {
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      counts.entries += 1;
      if (Buffer.byteLength(childRel) > GAME_PATH_MAX_BYTES) {
        found.push(`dossier cap: game/${childRel} is a path over ${GAME_PATH_MAX_BYTES} bytes`);
      }
      const childPath = join(path, entry.name);
      const stat = lstatSync(childPath);
      if (stat.isDirectory()) walk(childPath, childRel, counts);
      else if (stat.isFile()) counts.bytes += stat.size;
      else found.push(`dossier: game/${childRel} is a symbolic link or special file`);
    }
  };

  const gameCounts = { entries: 0, bytes: 0 };
  if (!existsSync(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
  } else {
    walk(gameDir, '', gameCounts);
    if (gameCounts.entries > caps.game_max_files!) {
      found.push(`dossier cap: game/ has ${gameCounts.entries} files and directories (max ${caps.game_max_files})`);
    }
    if (gameCounts.bytes > caps.game_max_bytes!) {
      found.push(`dossier cap: game/'s files come to ${gameCounts.bytes} bytes (max ${caps.game_max_bytes})`);
    }
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes`);
    }
  }

  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
    const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${shots.length} files (max ${maxShots})`);
    }
    for (const name of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
      }
      if (lstatSync(join(shotsDir, name)).size > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is over ${maxShotBytes} bytes`);
      }
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
