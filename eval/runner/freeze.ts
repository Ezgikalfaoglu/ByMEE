/// <reference types="node" />
/**
 * BM-062 · Freeze scenario set v1.0 and split the pilot inputs.
 *
 * The frozen set is the 30 scenario files as they are now. Its manifest (eval/frozen/scenario-set-v1.0.json)
 * keeps each file's SHA-256 and one hash over the whole set; a test fails when a file changes without a
 * new version. Every run record names the set version and its scenario's hash.
 *
 * Pilot split: the pilot (BM-063) uses only the two sample scenarios (eval/schema/samples, SEY-S1 and
 * SEY-S2, version 0.1). They are not in the formal set, so the prompts are never tuned on the 360's
 * inputs. The formal plan is runPlan(30 ids) with seed 2209: 30 × 2 languages × 2 conditions × 3 repeats.
 */

import { createHash } from 'crypto';
import { readFileSync } from 'fs';
import { join } from 'path';
import { runPlan } from '@/execution/policy';
import { sampleScenarios } from '../schema/samples';
import { scenarioSet } from '../schema/scenarios';

export const SET_VERSION = '1.0';
export const PLAN_SEED = 2209;
export const PILOT_IDS = sampleScenarios.map((s) => s.id);

export type Manifest = {
  setVersion: string;
  frozenOn: string;
  scenarios: Array<{ id: string; version: string; domain: string; caseType: string; sha256: string }>;
  setSha256: string;
  plan: { seed: number; langs: string[]; conditions: string[]; repeats: number; slots: number };
  pilot: { ids: string[]; versions: string[]; slots: number; note: string };
};

const sha = (text: string) => createHash('sha256').update(text, 'utf8').digest('hex');

/** The repository's eval/ folder (this file lives in eval/runner). */
const EVAL_DIR = join(__dirname, '..');

/** Line endings are normalised, so a Windows checkout gives the same hash. */
export const fileHash = (id: string) => {
  const dir = /-S\d+$/.test(id) ? join(EVAL_DIR, 'schema', 'samples') : join(EVAL_DIR, 'scenarios');
  return sha(readFileSync(join(dir, `${id}.json`), 'utf8').replace(/\r\n/g, '\n'));
};

export function buildManifest(frozenOn: string): Manifest {
  const scenarios = scenarioSet.map((s) => ({ id: s.id, version: s.version, domain: s.domain, caseType: s.caseType, sha256: fileHash(s.id) }));
  const plan = runPlan(scenarioSet.map((s) => s.id), { seed: PLAN_SEED });
  const pilot = runPlan(PILOT_IDS, { seed: PLAN_SEED, repeats: 1 });
  return {
    setVersion: SET_VERSION,
    frozenOn,
    scenarios,
    setSha256: sha(scenarios.map((s) => `${s.id}:${s.sha256}`).join('\n')),
    plan: { seed: PLAN_SEED, langs: ['en', 'tr'], conditions: ['A', 'B'], repeats: 3, slots: plan.length },
    pilot: {
      ids: PILOT_IDS,
      versions: sampleScenarios.map((s) => s.version),
      slots: pilot.length,
      note: 'Pilot inputs are the sample scenarios only; none of them is in the frozen set.',
    },
  };
}

export const MANIFEST_PATH = join(EVAL_DIR, 'frozen', `scenario-set-v${SET_VERSION}.json`);
export const readManifest = (): Manifest => JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'));
