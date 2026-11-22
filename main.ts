// LaunchScope's entrypoint for token-radar-01 (Node 22, standard library only).
//
// What a run does, in order: read the sealed snapshot (--input <file|dir>, defaulting to
// /input/snapshot.json), score it with the model in lib/model.ts, refuse the run if the
// model's own gate check finds the board wanting, then write the hand-in — board.json,
// data.js for the dashboard, copies of dashboard/ and screenshots/ — and finally
// dossier.json, the summary the judge reads, built last with the vendored make.fun
// library because the scorer rebuilds it from the output and compares bytes.
//
// The dashboard itself is a static page with no framework and no network: index.html,
// app.css and app.js render the data.js this program writes from the same board.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps (reference/gate.json): the text cap shapes bytes; the rest refuse. */
const DOSSIER_TEXT_CAP = 65536;
const SHOT_LIMITS = { max: 4, max_bytes: 524288 };
const SHOT_NAME_OK = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Read `--name value` or `--name=value` out of the arguments; `fallback` when absent. */
function readArg(name: string, fallback: string): string {
  const args = process.argv;
  const at = args.indexOf('--' + name);
  if (at >= 0 && at + 1 < args.length) return args[at + 1]!;
  const prefix = '--' + name + '=';
  const joined = args.find((a) => a.startsWith(prefix));
  return joined === undefined ? fallback : joined.slice(prefix.length);
}

/** One run-log line of board intelligence: the leader, and what the whole board prices at. */
function boardBrief(board: { name: string; implied_value_usd: number }[]): string {
  if (board.length === 0) return 'launchscope: the board is empty';
  let total = 0;
  for (const row of board) total += row.implied_value_usd;
  const leader = board[0]!;
  return `launchscope: leader ${leader.name} at $${leader.implied_value_usd.toLocaleString('en-US')}; the board prices ${board.length} launches at $${total.toLocaleString('en-US')} in all`;
}

/**
 * One run-log line on the dossier's budgets: its whole size against the gate's 1.5 MiB
 * and its judge-read text against the text cap — so a hand-in that would be cut or
 * refused is visible in the log before it is submitted, not after.
 */
function dossierBrief(dossier: Uint8Array): string {
  let textBytes = 0;
  try {
    const parsed: unknown = JSON.parse(Buffer.from(dossier).toString('utf8'));
    if (typeof parsed === 'object' && parsed !== null) {
      const text = (parsed as { text?: unknown }).text;
      if (typeof text === 'string') textBytes = Buffer.byteLength(text, 'utf8');
    }
  } catch {
    textBytes = 0;
  }
  return `launchscope: dossier ${dossier.byteLength.toLocaleString('en-US')} bytes of 1,572,864; its text ${textBytes.toLocaleString('en-US')} of ${DOSSIER_TEXT_CAP.toLocaleString('en-US')}`;
}

/** Copy a directory's regular files into `dest`, skipping dot-names; returns what was copied. */
function copyDirFiles(source: string, dest: string): string[] {
  if (!existsSync(source)) return [];
  mkdirSync(dest, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(source)) {
    if (name.startsWith('.')) continue;
    const from = join(source, name);
    if (!statSync(from).isFile()) continue;
    copyFileSync(from, join(dest, name));
    copied.push(name);
  }
  return copied;
}

/** Refuse the run (exit 1) when a screenshot's name breaks the gate's naming rule. */
function checkShotNames(shots: string[]): void {
  for (const name of shots) {
    if (!SHOT_NAME_OK.test(name)) {
      process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
      process.exit(1);
    }
  }
}

const inputArg = readArg('input', '/input');
const snapshotFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(snapshotFile)) {
  process.stderr.write(`token radar: no snapshot at ${snapshotFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const outDir = readArg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(snapshotFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), JSON.stringify({ rows: board }) + '\n');
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

copyDirFiles(join(repoDir, 'dashboard'), join(outDir, 'dashboard'));
const shots = copyDirFiles(join(repoDir, 'screenshots'), join(outDir, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
checkShotNames(shots);

// The dossier goes last: the scorer rebuilds it from this output directory and compares.
const dossier = buildDossier(outDir, {
  text_max_bytes: DOSSIER_TEXT_CAP,
  screenshots: SHOT_LIMITS,
  dashboard: { max_files: 400, max_bytes: 4194304 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')} (3 files), ${join(outDir, 'screenshots')} (${shots.length} images) and ${join(outDir, 'dossier.json')}\n` +
    `${boardBrief(board)}\n` +
    `${dossierBrief(dossier)}\n`,
);
