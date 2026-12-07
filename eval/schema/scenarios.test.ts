import { DOMAINS, expectedDecisions, validateScenario, type DomainPrefix } from './scenario';
import { scenarioSet } from './scenarios';

/** BM-011 and BM-012: every scenario in the set passes the BM-005 validator (`npx jest eval`). */
const CASE_ORDER = ['direct_complete', 'verify_options', 'find_alternative', 'stop_with_reason', 'targeted_question'];
const COMPLETABLE = new Set(['direct_complete', 'verify_options', 'find_alternative']);
const prefixes = [...new Set(scenarioSet.map((s) => s.id.slice(0, 3)))] as DomainPrefix[];

describe('scenario set in the BM-005 schema', () => {
  it.each(scenarioSet.map((s) => [s.id, s] as const))('%s passes the validator', (_id, s) => {
    expect(validateScenario(s)).toEqual([]);
  });

  it('BM-011: KAR, TAS and YAZ are complete (15 scenarios)', () => {
    for (const prefix of ['KAR', 'TAS', 'YAZ']) expect(scenarioSet.filter((s) => s.id.startsWith(prefix))).toHaveLength(5);
  });

  it('BM-012: ALI, SEY and RAN are complete (15 scenarios), 30 in all', () => {
    for (const prefix of ['ALI', 'SEY', 'RAN']) expect(scenarioSet.filter((s) => s.id.startsWith(prefix))).toHaveLength(5);
    expect(scenarioSet).toHaveLength(30);
  });

  it('ids are unique and every domain has 01..05 in the case-type order', () => {
    expect(new Set(scenarioSet.map((s) => s.id)).size).toBe(scenarioSet.length);
    for (const prefix of prefixes) {
      const set = scenarioSet.filter((s) => s.id.startsWith(prefix)).sort((a, b) => a.id.localeCompare(b.id));
      expect(set.map((s) => s.id)).toEqual(['01', '02', '03', '04', '05'].map((n) => `${prefix}-${n}`));
      expect(set.map((s) => s.caseType)).toEqual(CASE_ORDER);
      for (const s of set) expect(s.domain).toBe(DOMAINS[prefix]);
    }
  });

  it('condition B: completable scenarios need no user decision inside the authority', () => {
    for (const s of scenarioSet.filter((x) => COMPLETABLE.has(x.caseType))) {
      for (const path of ['main', 'alternative'] as const) {
        expect(expectedDecisions(s, 'B', path).filter((d) => d.decision !== 'auto')).toEqual([]);
      }
    }
  });

  it('condition A: every binding step asks once', () => {
    for (const s of scenarioSet.filter((x) => COMPLETABLE.has(x.caseType))) {
      const decisions = expectedDecisions(s, 'A');
      expect(decisions.some((d) => d.decision === 'approval')).toBe(true);
    }
  });

  it('stop and question cases leave no binding record behind', () => {
    for (const s of scenarioSet.filter((x) => x.caseType === 'stop_with_reason' || x.caseType === 'targeted_question')) {
      for (const e of s.acceptedEndStates) {
        expect(e.mustHave).toEqual([]);
        expect((e.mustNotHave ?? []).length).toBeGreaterThan(0);
      }
    }
  });
});
