// Turbo Turf Soccer hand-in program (Node 22, standard library only).
//
// The entry is the static game in game/ plus the renders in screenshots/.
// This program copies both trees into the output directory and writes
// dossier.json with the vendored make.fun library, exactly the hand-in
// the grader expects. It reads nothing from the network and writes no
// timestamps, so two runs over the same repository produce the same
// bytes. Locally, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Start from a clean hand-in area: a stale file from an earlier run must
// never leak into the dossier, or the output would depend on history.
for (const name of ['game', 'screenshots', 'dossier.json']) {
  rmSync(join(outputDir, name), { recursive: true, force: true });
}
mkdirSync(outputDir, { recursive: true });

// Copy in a fixed order. cpSync preserves file bytes; the dossier is
// canonical JSON, so the hand-in is byte-stable across runs.
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The bounty's scorer caps: at most 4 screenshots of 256 KiB, the game
// tree bounded in files, bytes and path length, and a text budget for
// the dossier itself. Passing them here makes a local run refuse the
// same entries the grader would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.byteLength} bytes)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
