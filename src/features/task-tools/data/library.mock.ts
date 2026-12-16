/**
 * Scenario library data for 32 Scenario library (BM-068) and 33 Run setup (BM-069), Eda.
 * The 30 scenarios are the evaluation set itself (eval/scenarios, validated by eval/schema). The app
 * only reads them; answers go through run('tools', …) like every mock, so loading and error can be tested.
 */

import type { Scenario } from '../../../../eval/schema/scenario';
import { scenarioSet } from '../../../../eval/schema/scenarios';
import { run, type Result } from '@/services';

export function readScenarios(): readonly Scenario[] {
  return scenarioSet;
}

export function readScenario(id: string): Scenario | null {
  return scenarioSet.find((s) => s.id === id) ?? null;
}

export function getScenarios(): Promise<Result<readonly Scenario[]>> {
  return run('tools', () => readScenarios());
}
