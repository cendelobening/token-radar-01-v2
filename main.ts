// Token Launch Radar — the entrypoint (Node 22, standard library only).
//
// Reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>), scores every
// protocol that records no token with the banded peer-anchored model in lib/model.ts (radar-3:
// the whole pre-token universe ranked, a quartile value band and a confidence grade per row),
// writes the ranked board to /output/board.json, writes the dashboard's data beside the page as
// /output/data.js, copies this repository's dashboard/ and screenshots/ into /output, and
// finishes by writing /output/dossier.json with buildDossier from vendor/makefun-board.ts —
// the dossier is written last because the scorer rebuilds it from the same /output and compares
// bytes.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The dossier's text cap and the screenshot caps, from the gate's reference figures. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot; returns the names and their total bytes. */
function copyFiles(from: string, to: string): { names: string[]; bytes: number } {
  if (!existsSync(from)) return { names: [], bytes: 0 };
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  let bytes = 0;
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    names.push(name);
    bytes += statSync(path).size;
  }
  return { names, bytes };
}

const dashboardCopy = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
// The dossier's text shows the dashboard's source whole only while it fits the text cap; a page
// past it is cut and the judge reads a partial source. Treat an over-cap dashboard as a build
// failure rather than handing in a truncated entry.
if (dashboardCopy.bytes > TEXT_MAX_BYTES) {
  process.stderr.write(`token radar: dashboard source is ${dashboardCopy.bytes} bytes, past the dossier's ${TEXT_MAX_BYTES}-byte text cap: the judge would read a cut page\n`);
  process.exit(1);
}
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots')).names;
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

/** A screenshot's pixel dimensions from its own header bytes: PNG IHDR or the first JPEG SOF marker. */
function imageSize(path: string): { width: number; height: number } | null {
  const buf = readFileSync(path);
  if (buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let at = 2;
    while (at + 9 < buf.length) {
      if (buf[at] !== 0xff) return null;
      const marker = buf[at + 1]!;
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: buf.readUInt16BE(at + 5), width: buf.readUInt16BE(at + 7) };
      }
      at += 2 + buf.readUInt16BE(at + 2);
    }
  }
  return null;
}

// The gate refuses a screenshot past 512 KiB, a long side past 1440 or a short side under 800.
// Catch a bad render here, at build time, instead of handing in an entry the scorer zeroes.
for (const name of shots) {
  const path = join(here, 'screenshots', name);
  const bytes = statSync(path).size;
  if (bytes > SCREENSHOT_CAPS.max_bytes) {
    process.stderr.write(`token radar: screenshots/${name} is ${bytes} bytes, past the ${SCREENSHOT_CAPS.max_bytes}-byte cap\n`);
    process.exit(1);
  }
  const size = imageSize(path);
  if (size === null) {
    process.stderr.write(`token radar: screenshots/${name}: not a whole PNG or JPEG this program can measure\n`);
    process.exit(1);
  }
  const long = Math.max(size.width, size.height);
  const short = Math.min(size.width, size.height);
  if (long > 1440 || short < 800) {
    process.stderr.write(`token radar: screenshots/${name} is ${size.width}x${size.height}: the gate wants a long side at most 1440 and a short side at least 800\n`);
    process.exit(1);
  }
}

writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

// The gate refuses a dossier past 1.5 MiB; buildDossier already refuses the pieces past their
// caps, but the assembled file is this program's last chance to catch the total before hand-in.
const dossierBytes = statSync(join(out, 'dossier.json')).size;
if (dossierBytes > 1_572_864) {
  process.stderr.write(`token radar: dossier.json is ${dossierBytes} bytes, past the 1.5 MiB cap\n`);
  process.exit(1);
}

const confidenceMix = ['A', 'B', 'C'].map((g) => `${g}:${board.filter((r) => r.confidence === g).length}`).join(' ');
const bandWidths = board.map((r) => (r.implied_low_usd > 0 ? r.implied_high_usd / r.implied_low_usd : 0)).sort((a, b) => a - b);
const medianBand = bandWidths.length > 0 ? bandWidths[Math.floor(bandWidths.length / 2)]!.toFixed(2) : 'n/a';

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} of ${radar.universe_size} pre-token protocols ranked (${radar.early_size} early finds below the floor, ${radar.live_size} trading peers listed apart)\n` +
    `token radar: confidence mix ${confidenceMix}, median value band x${medianBand} (high/low)\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (${dashboardCopy.bytes} bytes of source), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')} (${dossierBytes} bytes)\n` +
    `token radar: top of the board: ${board.slice(0, 5).map((r) => `#${r.rank} ${r.name} $${r.implied_value_usd.toLocaleString('en-US')} (band $${r.implied_low_usd.toLocaleString('en-US')}-$${r.implied_high_usd.toLocaleString('en-US')}, ${r.confidence})`).join(' - ')}\n`,
);
