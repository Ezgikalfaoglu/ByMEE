/** Shared, transport agnostic scenario contracts (BM-005). */
export type ScenarioCategory = 'wellness' | 'travel' | 'shopping' | 'career' | 'daily-life';

export type ScenarioCriterion = {
  id: string;
  label: string;
  /** Relative importance; must be a finite number greater than zero. */
  weight: number;
  /** Whether failure makes an option ineligible, regardless of its score. */
  required?: boolean;
};

export type ScenarioOption = {
  id: string;
  title: string;
  /** Scores use a 0..100 scale. Omitted scores are treated as unknown. */
  scores: Readonly<Record<string, number | undefined>>;
  /** Failed required criteria exclude the option. */
  failedRequirements?: readonly string[];
};

export type Scenario = {
  id: string;
  title: string;
  category: ScenarioCategory;
  description: string;
  criteria: readonly ScenarioCriterion[];
  options: readonly ScenarioOption[];
  dataLabel: 'Sample data' | 'Simulation';
};

export type ScoredOption = {
  option: ScenarioOption;
  score: number | null;
  eligible: boolean;
  missingCriteria: string[];
};

export type ScoringErrorCode = 'NO_CRITERIA' | 'INVALID_CRITERION' | 'DUPLICATE_CRITERION' | 'INVALID_SCORE' | 'DUPLICATE_OPTION';
export class ScenarioScoringError extends Error {
  constructor(readonly code: ScoringErrorCode, message: string) {
    super(message);
    this.name = 'ScenarioScoringError';
  }
}
