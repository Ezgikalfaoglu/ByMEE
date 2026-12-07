import { ScenarioScoringError, type Scenario, type ScoredOption } from './types';

/**
 * Weighted mean over known scores only. Criteria weights are relative. A failed
 * required criterion disqualifies an option. Ties are stable by option id.
 */
export function scoreScenario(scenario: Scenario): ScoredOption[] {
  if (!scenario.criteria.length) throw new ScenarioScoringError('NO_CRITERIA', 'A scenario needs at least one scoring criterion.');
  const ids = new Set<string>();
  for (const criterion of scenario.criteria) {
    if (ids.has(criterion.id)) throw new ScenarioScoringError('DUPLICATE_CRITERION', `Duplicate criterion: ${criterion.id}`);
    ids.add(criterion.id);
    if (!criterion.id.trim() || !Number.isFinite(criterion.weight) || criterion.weight <= 0) {
      throw new ScenarioScoringError('INVALID_CRITERION', `Criterion ${criterion.id || '(empty)'} must have a positive finite weight.`);
    }
  }
  const optionIds = new Set<string>();
  const results = scenario.options.map((option): ScoredOption => {
    if (optionIds.has(option.id)) throw new ScenarioScoringError('DUPLICATE_OPTION', `Duplicate option: ${option.id}`);
    optionIds.add(option.id);
    const failed = new Set(option.failedRequirements ?? []);
    const missingCriteria: string[] = [];
    let weightedTotal = 0;
    let activeWeight = 0;
    for (const criterion of scenario.criteria) {
      const value = option.scores[criterion.id];
      if (value === undefined) {
        missingCriteria.push(criterion.id);
        continue;
      }
      if (!Number.isFinite(value) || value < 0 || value > 100) {
        throw new ScenarioScoringError('INVALID_SCORE', `Score for ${option.id}/${criterion.id} must be between 0 and 100.`);
      }
      weightedTotal += value * criterion.weight;
      activeWeight += criterion.weight;
    }
    const eligible = !scenario.criteria.some((c) => c.required && failed.has(c.id));
    return { option, score: activeWeight ? Math.round((weightedTotal / activeWeight) * 100) / 100 : null, eligible, missingCriteria };
  });
  return results.sort((a, b) => Number(b.eligible) - Number(a.eligible)
    || (b.score ?? -1) - (a.score ?? -1)
    || a.option.id.localeCompare(b.option.id));
}
