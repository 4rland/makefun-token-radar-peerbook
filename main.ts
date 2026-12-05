// token-radar-01: a sealed snapshot in, a ranked launch radar out.
//
// Node 22, standard library only, no network. The program reads the snapshot, scores every protocol
// that records no token with lib/model.ts, writes the ranked board to /output/board.json, writes the
// dashboard's data next to the page as /output/data.js, copies dashboard/ and screenshots/ into
// /output, and last writes /output/dossier.json with the vendored make.fun library.
//
// Both runs of this program must write the same bytes: nothing here reads the clock, a random source
// or the network, and every collection is ordered before it is written.
//
// Outside the grader: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's caps: only the text cap shapes the bytes; the rest refuse. */
const CAPS = {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
} as const;

/** The fewest screenshots the gate takes: the board, a protocol's detail, a filtered board. */
const FEWEST_SHOTS = 3;
const PLAIN_IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** `--name value` or `--name=value` from the arguments, else the fallback. */
function flag(name: string, fallback: string): string {
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (eq !== undefined) return eq.slice(name.length + 3);
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && at + 1 < process.argv.length ? process.argv[at + 1]! : fallback;
}

const inputPath = flag('input', '/input');
const snapshotFile = inputPath.endsWith('.json') ? inputPath : join(inputPath, 'snapshot.json');
if (!existsSync(snapshotFile)) {
  process.stderr.write(`token radar: no snapshot at ${snapshotFile}\n`);
  process.exit(2);
}
const outDir = flag('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(snapshotFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the board the model wrote is refused: ${issue}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ as_of: snapshot.as_of, model_version: radar.model_version, rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

/** Copy one directory's regular files, skipping names that begin with a dot. */
function copyFlat(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    names.push(name);
  }
  return names;
}

const page = copyFlat(join(root, 'dashboard'), join(outDir, 'dashboard'));
if (!page.includes('index.html')) {
  process.stderr.write('token radar: dashboard/ holds no index.html\n');
  process.exit(1);
}
if (!page.some((n) => n.endsWith('.css')) || !page.some((n) => n.endsWith('.js'))) {
  process.stderr.write('token radar: dashboard/ needs at least one .css and one .js beside index.html\n');
  process.exit(1);
}

const shots = copyFlat(join(root, 'screenshots'), join(outDir, 'screenshots'));
if (shots.length < FEWEST_SHOTS) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length}: hand in ${FEWEST_SHOTS}, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!PLAIN_IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// Written last: the scorer rebuilds the dossier from this /output and compares it byte for byte.
writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, CAPS));

const top = board[0]!;
process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols in the snapshot, ${snapshot.watchlist.length} on the watchlist, ` +
    `${board.length} ranked (${radar.bench_total} benched), top is ${top.name} at $${top.implied_value_usd}\n` +
    `token radar: wrote board.json, data.js, dashboard/ (${page.length} files), screenshots/ (${shots.length}) and dossier.json\n`,
);