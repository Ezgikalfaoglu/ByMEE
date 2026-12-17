/// <reference types="node" />
/**
 * BM-074 · Runs the 360 evaluation runs (or the pilot) and writes the results into the repository.
 *
 *   npm run eval:360 -- --mode record [--pilot] [--only KAR-01] [--limit 10] [--shard 1/4]
 *   npm run eval:360 -- --mode replay          (same runs from the tapes, no model call; checks they repeat)
 *   npm run eval:360 -- --mode rules           (no model: the dry run of the pipeline, not data)
 *   npm run eval:360 -- --summary              (only rebuild summary.json / summary.md)
 *   npm run eval:360 -- --mode record --redo 2,7   (run these slots again; the newest record counts)
 *
 * record needs the Beemy server and the access code: BEEMY_ACCESS_CODE=… (or --code), and optionally
 * BEEMY_SERVER=https://… (default: the team's Worker). The key stays on the server.
 *
 * Output: eval/results/v1.0/<formal|pilot>[-runner<version>]/<mode>/ (runner 1.0 wrote formal/ and pilot/;
 * replay those with the commit that made them, dba5061)
 *   runs.jsonl          one RunRecord per line (shards: runs.shard-k.jsonl); invalid attempts kept
 *   tapes/<runId>.json  every model answer of the run (record) — what replay plays back
 *   summary.json, summary.md
 * A run that stopped half way continues: slots with a valid record are skipped.
 */

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';
import { runPlan, type RunSlot } from '@/execution/policy';
import { newTape, researchGateway, serverTransport, type ModelTape } from '@/model';
import { sampleScenarios } from '../schema/samples';
import { scenarioSet } from '../schema/scenarios';
import type { Scenario } from '../schema/scenario';
import { buildManifest, fileHash, PLAN_SEED, readManifest, SET_VERSION } from './freeze';
import { RUNNER_VERSION } from './agent';
import { runEvalSlot, runIdOf, type RunMode, type RunRecord } from './slot';
import { summarize, summaryMarkdown } from './summary';

const DEFAULT_SERVER = 'https://beemy-server.selinezgikal.workers.dev';

type Args = { mode: RunMode; pilot: boolean; only: string[]; redo: number[]; limit: number; shard: [number, number] | null; code: string | null; server: string; summaryOnly: boolean };

function parseArgs(argv: string[]): Args {
  const a: Args = { mode: 'rules', pilot: false, only: [], redo: [], limit: Infinity, shard: null, code: process.env.BEEMY_ACCESS_CODE ?? null, server: process.env.BEEMY_SERVER ?? DEFAULT_SERVER, summaryOnly: false };
  for (let i = 0; i < argv.length; i += 1) {
    const k = argv[i];
    const v = () => argv[++i];
    if (k === '--mode') a.mode = v() as RunMode;
    else if (k === '--pilot') a.pilot = true;
    else if (k === '--only') a.only = v().split(',');
    // Run these slot numbers again even though they have a valid record (the newest record counts).
    else if (k === '--redo') a.redo = v().split(',').map(Number);
    else if (k === '--limit') a.limit = Number(v());
    else if (k === '--shard') {
      const [x, n] = v().split('/').map(Number);
      a.shard = [x, n];
    } else if (k === '--code') a.code = v();
    else if (k === '--server') a.server = v();
    else if (k === '--summary') a.summaryOnly = true;
    else throw new Error(`Unknown option ${k}`);
  }
  if (!['record', 'replay', 'rules'].includes(a.mode)) throw new Error('--mode is record, replay or rules');
  return a;
}

const ROOT = join(__dirname, '..', 'results', `v${SET_VERSION}`);
/** v1.0 results stay in formal/ and pilot/; a later runner writes next to them (formal-runner1.1/…). */
const dirFor = (pilot: boolean, mode: RunMode) => join(ROOT, `${pilot ? 'pilot' : 'formal'}${RUNNER_VERSION === '1.0' ? '' : `-runner${RUNNER_VERSION}`}`, mode);

function readRuns(dir: string): RunRecord[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /^runs(\.shard-\d+)?\.jsonl$/.test(f))
    .flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as RunRecord));
}

function writeSummary(dir: string, planned: number, title: string) {
  const s = summarize(readRuns(dir), planned);
  writeFileSync(join(dir, 'summary.json'), JSON.stringify(s, null, 2) + '\n');
  writeFileSync(join(dir, 'summary.md'), summaryMarkdown(s, title));
  return s;
}

/** A session token from the server (POST /session with the access code). */
async function session(server: string, code: string): Promise<string> {
  const res = await fetch(`${server.replace(/\/$/, '')}/session`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accessCode: code }) });
  if (!res.ok) throw new Error(`The server refused the access code (${res.status}).`);
  return ((await res.json()) as { token: string }).token;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const manifest = readManifest();
  const fresh = buildManifest(manifest.frozenOn);
  if (fresh.setSha256 !== manifest.setSha256) throw new Error('The scenario files changed after the freeze (v1.0). Restore them or freeze a new version.');

  const pool: ReadonlyArray<Scenario> = args.pilot ? sampleScenarios : scenarioSet;
  const plan: RunSlot[] = runPlan(pool.map((s) => s.id), { seed: PLAN_SEED, repeats: args.pilot ? 1 : 3 });
  const dir = dirFor(args.pilot, args.mode);
  mkdirSync(join(dir, 'tapes'), { recursive: true });
  const title = `${args.pilot ? 'Pilot' : '360 evaluation runs'} · runner ${RUNNER_VERSION} · ${args.mode}`;
  if (args.summaryOnly) {
    writeSummary(dir, plan.length, title);
    return;
  }

  const done = new Set(readRuns(dir).filter((r) => r.valid).map((r) => r.slot.n));
  const todo = plan
    .filter((s) => !args.only.length || args.only.includes(s.scenarioId))
    .filter((s) => !args.shard || (s.n - 1) % args.shard[1] === args.shard[0] - 1)
    .filter((s) => !done.has(s.n) || args.redo.includes(s.n))
    .slice(0, args.limit);
  const out = join(dir, args.shard ? `runs.shard-${args.shard[0]}.jsonl` : 'runs.jsonl');

  let token: string | null = null;
  if (args.mode === 'record') {
    if (!args.code) throw new Error('record needs the access code: BEEMY_ACCESS_CODE=… or --code …');
    token = await session(args.server, args.code);
  }
  const recordDir = dirFor(args.pilot, 'record');

  console.log(`${title}: ${todo.length} slots to run (${done.size} already done) → ${out}`);
  let mismatches = 0;
  for (const slot of todo) {
    const scenario = pool.find((s) => s.id === slot.scenarioId)!;
    const runId = runIdOf(slot);
    let gateway;
    let tape: ModelTape | null = null;
    let recorded: RunRecord | undefined;
    if (args.mode === 'record') {
      tape = newTape(runId);
      gateway = researchGateway({ tape, transport: serverTransport(args.server, () => token) }, { monthlyLimitUsd: 10 });
    } else if (args.mode === 'replay') {
      const path = join(recordDir, 'tapes', `${runId}.json`);
      if (!existsSync(path)) {
        console.log(`  ${runId}: no tape, skipped`);
        continue;
      }
      gateway = researchGateway({ replay: JSON.parse(readFileSync(path, 'utf8')) as ModelTape });
      recorded = readRuns(recordDir).filter((r) => r.runId === runId && r.valid).pop();
    }
    const record = await runEvalSlot(scenario, slot, { mode: args.mode, setVersion: SET_VERSION, sha256: fileHash(scenario.id), gateway });
    // Invalid runs keep their tape too (as .invalid.json): it shows what the model answered.
    if (tape) writeFileSync(join(dir, 'tapes', `${runId}${record.valid ? '' : '.invalid'}.json`), JSON.stringify(tape) + '\n');
    if (recorded) {
      const same = JSON.stringify([recorded.records, recorded.message, recorded.outcome]) === JSON.stringify([record.records, record.message, record.outcome]);
      if (!same) mismatches += 1;
      (record as RunRecord & { replaySameAsRecord?: boolean }).replaySameAsRecord = same;
    }
    appendFileSync(out, JSON.stringify(record) + '\n');
    console.log(`  #${slot.n} ${runId}: ${record.outcome}${record.valid ? '' : ` (${record.invalidReason})`}`);
  }
  const s = writeSummary(dir, plan.length, title);
  console.log(`Done. ${s.ranSlots}/${s.plannedSlots} slots, success ${s.overall.success}, main target ${s.mainTarget.met}/${s.mainTarget.of}.${args.mode === 'replay' ? ` Replay differences: ${mismatches}.` : ''}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
