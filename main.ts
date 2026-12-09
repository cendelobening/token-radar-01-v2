// Token Launch Radar — entrypoint (Node 22, standard library only).
//
// Pipeline: read the sealed snapshot, score it with the banded peer-anchored
// model in lib/model.ts (radar-3: the whole pre-token universe ranked, a
// quartile value band and a confidence grade per row), then publish — the
// ranked board as board.json, the dashboard's dataset as data.js beside a copy
// of this repository's dashboard/ and screenshots/, and finally dossier.json,
// assembled by buildDossier from vendor/makefun-board.ts. The dossier goes
// last on purpose: the scorer rebuilds it from the same output directory and
// compares bytes, so everything it describes must already be in place.
//
// Inputs and outputs:
//   --input <file|dir>   the snapshot file, or a directory holding snapshot.json
//                        (default /input, the grader's mount)
//   --output <dir>       where to publish (default: $MAKEFUN_OUTPUT_DIR, else /output)
//
// Every refusal the gate would make — an over-cap dashboard, a bad screenshot,
// an over-size dossier — is checked here at build time and fails the run with
// the reason on stderr, rather than handing in an entry the scorer zeroes.
//
// Local run:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

/** The gate's reference figures: the dossier text cap and the screenshot caps. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DOSSIER_MAX_BYTES = 1_572_864;
const SCREENSHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const here = fileURLToPath(new URL('.', import.meta.url));

/** Print a refusal to stderr and end the run with the given exit code. */
function fail(message: string, code: number): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

/** The value of `--name` in the arguments — `--name value` or `--name=value` — else the fallback. */
function argValue(name: string, fallback: string): string {
  const flag = `--${name}`;
  const at = process.argv.indexOf(flag);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const inline = process.argv.find((a) => a.startsWith(`${flag}=`));
  return inline === undefined ? fallback : inline.slice(flag.length + 1);
}

/* ------------------------------------------------------------- the snapshot */

const inputArg = argValue('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  fail(`no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input`, 2);
}
const outDir = argValue('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) fail(`the model wrote a board the gate refuses: ${issue}`, 1);

/* ------------------------------------------------------------ publish files */

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

/**
 * Copy one directory's regular files into `to`, skipping dotfiles, and report
 * the names copied and their total size. A missing source directory copies
 * nothing and reports empty.
 */
function copyTree(from: string, to: string): { names: string[]; bytes: number } {
  if (!existsSync(from)) return { names: [], bytes: 0 };
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  let bytes = 0;
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const source = join(from, name);
    if (!statSync(source).isFile()) continue;
    copyFileSync(source, join(to, name));
    names.push(name);
    bytes += statSync(source).size;
  }
  return { names, bytes };
}

// The dossier shows the dashboard's source whole only while it fits the text
// cap; past it the judge reads a cut page. Treat an over-cap dashboard as a
// build failure here rather than submitting a truncated entry.
const dashboardCopy = copyTree(join(here, 'dashboard'), join(outDir, 'dashboard'));
if (dashboardCopy.bytes > TEXT_MAX_BYTES) {
  fail(`dashboard source is ${dashboardCopy.bytes} bytes, past the dossier's ${TEXT_MAX_BYTES}-byte text cap: the judge would read a cut page`, 1);
}

const shotNames = copyTree(join(here, 'screenshots'), join(outDir, 'screenshots')).names;
if (shotNames.length < 3) {
  fail(`screenshots/ holds ${shotNames.length} image${shotNames.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`, 1);
}
for (const name of shotNames) {
  if (!SCREENSHOT_NAME.test(name)) {
    fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`, 1);
  }
}

/* -------------------------------------------------------- screenshot checks */

/**
 * A screenshot's pixel dimensions, read from its own header bytes: the PNG
 * IHDR fields, or the first JPEG start-of-frame marker. Null when the file is
 * neither format, or ends before the dimensions appear.
 */
function imageSize(path: string): { width: number; height: number } | null {
  const buf = readFileSync(path);
  const isPng = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  if (isPng) return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  const isJpeg = buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8;
  if (!isJpeg) return null;
  let at = 2;
  while (at + 9 < buf.length) {
    if (buf[at] !== 0xff) return null;
    const marker = buf[at + 1]!;
    const isStartOfFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isStartOfFrame) return { height: buf.readUInt16BE(at + 5), width: buf.readUInt16BE(at + 7) };
    at += 2 + buf.readUInt16BE(at + 2);
  }
  return null;
}

// The gate refuses a screenshot past 512 KiB, a long side past 1440, or a
// short side under 800. Catch a bad render here, at build time.
for (const name of shotNames) {
  const path = join(here, 'screenshots', name);
  const bytes = statSync(path).size;
  if (bytes > SCREENSHOT_CAPS.max_bytes) {
    fail(`screenshots/${name} is ${bytes} bytes, past the ${SCREENSHOT_CAPS.max_bytes}-byte cap`, 1);
  }
  const size = imageSize(path);
  if (size === null) fail(`screenshots/${name}: not a whole PNG or JPEG this program can measure`, 1);
  const longSide = Math.max(size.width, size.height);
  const shortSide = Math.min(size.width, size.height);
  if (longSide > 1440 || shortSide < 800) {
    fail(`screenshots/${name} is ${size.width}x${size.height}: the gate wants a long side at most 1440 and a short side at least 800`, 1);
  }
}

/* ------------------------------------------------------------------ dossier */

// Written last: buildDossier describes the output directory as it finds it,
// and the scorer rebuilds and compares — nothing may be published after it.
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }),
);

// buildDossier refuses the pieces past their own caps; the assembled file's
// total is this program's last chance to catch an over-size dossier.
const dossierBytes = statSync(join(outDir, 'dossier.json')).size;
if (dossierBytes > DOSSIER_MAX_BYTES) {
  fail(`dossier.json is ${dossierBytes} bytes, past the 1.5 MiB cap`, 1);
}

/* ------------------------------------------------------------------ summary */

const gradeCounts = (grade: string): number => board.filter((r) => r.confidence === grade).length;
const confidenceMix = ['A', 'B', 'C'].map((g) => `${g}:${gradeCounts(g)}`).join(' ');
const bandRatios = board.map((r) => (r.implied_low_usd > 0 ? r.implied_high_usd / r.implied_low_usd : 0)).sort((a, b) => a - b);
const medianBand = bandRatios.length > 0 ? bandRatios[Math.floor(bandRatios.length / 2)]!.toFixed(2) : 'n/a';
const topLine = board
  .slice(0, 5)
  .map((r) => `#${r.rank} ${r.name} $${r.implied_value_usd.toLocaleString('en-US')} (band $${r.implied_low_usd.toLocaleString('en-US')}-$${r.implied_high_usd.toLocaleString('en-US')}, ${r.confidence})`)
  .join(' - ');

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} of ${radar.universe_size} pre-token protocols ranked (${radar.early_size} early finds below the floor, ${radar.live_size} trading peers listed apart)\n` +
    `token radar: confidence mix ${confidenceMix}, median value band x${medianBand} (high/low)\n` +
    `token radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')} (${dashboardCopy.bytes} bytes of source), ${join(outDir, 'screenshots')} (${shotNames.length} images) and ${join(outDir, 'dossier.json')} (${dossierBytes} bytes)\n` +
    `token radar: top of the board: ${topLine}\n`,
);
