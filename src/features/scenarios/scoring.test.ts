import { scoreScenario } from './scoring';
import { samplePilatesScenario } from './sample-scenario';
import type { Scenario } from './types';

const sample: Scenario = {
  id: 'sample', title: 'Sample studio search', category: 'wellness', description: 'Test scenario', dataLabel: 'Sample data',
  criteria: [{ id: 'price', label: 'Price', weight: 2 }, { id: 'distance', label: 'Distance', weight: 1, required: true }],
  options: [
    { id: 'b', title: 'B', scores: { price: 80, distance: 60 } },
    { id: 'a', title: 'A', scores: { price: 90, distance: 50 } },
    { id: 'c', title: 'C', scores: { price: 100 }, failedRequirements: ['distance'] },
  ],
};

describe('scoreScenario', () => {
  it('ranks the labelled sample scenario and excludes a required budget failure', () => {
    const result = scoreScenario(samplePilatesScenario);
    expect(result[0].eligible).toBe(true);
    expect(result[result.length - 1].eligible).toBe(false);
    expect(samplePilatesScenario.dataLabel).toBe('Sample data');
  });
  it('calculates weighted means and sorts by score then id', () => {
    expect(scoreScenario(sample).map((r) => [r.option.id, r.score])).toEqual([['a', 76.67], ['b', 73.33], ['c', 100]]);
  });
  it('marks required failures ineligible while retaining the calculated score', () => {
    expect(scoreScenario(sample)[2].eligible).toBe(false);
  });
  it('renormalizes using only known scores', () => {
    const scenario = { ...sample, options: [{ id: 'x', title: 'X', scores: { price: 75 } }] };
    expect(scoreScenario(scenario)[0].score).toBe(75);
  });
  it('reports invalid scores and duplicate criteria', () => {
    expect(() => scoreScenario({ ...sample, options: [{ id: 'x', title: 'X', scores: { price: 101 } }] })).toThrow('between 0 and 100');
    expect(() => scoreScenario({ ...sample, criteria: [...sample.criteria, sample.criteria[0]] })).toThrow('Duplicate criterion');
  });
});
