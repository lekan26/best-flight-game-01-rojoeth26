// Sunset Ring Run — the hand-in program (Node 22, standard library only).
//
// The game lives in game/ beside this file: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, Three.js
// vendored under game/vendor/, no network request anywhere). This program
// copies game/ and screenshots/ into the output directory and writes
// /output/dossier.json, the summary the judge reads, built with the
// vendored make.fun library (vendor/makefun-game.ts, unchanged from the
// kit, so the gate rebuilds the same bytes and they match).
//
// Run it outside the grader's container with MAKEFUN_OUTPUT_DIR:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The game first: every file under game/, including the vendored Three.js
// build and the screenshots' source, copied as-is.
mkdirSync(outDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });

// The screenshots: 1-cover.jpg is first by name and is the cover the
// judge sees first. They are real renders of the game's own code.
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// The dossier, with the scorer's own caps: at most 4 screenshots, each at
// most 256 KiB; at most 993 files and 48 MiB under game/; no path under
// game/ over 1000 bytes. The dossier text itself is capped at 160 KiB.
const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

// Report what was handed in, from the dossier itself, so a bad copy is
// visible at once instead of surfacing at the gate. The dossier is
// canonical JSON bytes; its Game block is text inside it, with a Totals
// line naming the file count and the bytes.
const dossierText = new TextDecoder().decode(dossier);
const dossierJson = JSON.parse(dossierText) as { images?: unknown[]; text?: string };
const totals = /Totals: (\d+) files and directories \((\d+) bytes\)/.exec(dossierJson.text ?? '');
console.log(
  'Sunset Ring Run handed in to ' + outDir + ': ' +
  (totals ? totals[1] + ' files and directories, ' + totals[2] + ' bytes' : 'dossier written') +
  ', ' + (dossierJson.images?.length ?? '?') + ' screenshots',
);
