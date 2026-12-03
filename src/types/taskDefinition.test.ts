import {
  applyProfileDefaults,
  isWithinAuthority,
  validateTaskDefinition,
  type TaskDefinition,
} from './taskDefinition';

/** Synthetic example: the "Antalya trip" task from screen 35. */
const antalyaTrip = (): TaskDefinition => ({
  id: 'task-antalya',
  title: 'Antalya trip',
  goal: 'Book a hotel in Antalya for two nights next weekend.',
  hardConstraints: [
    { id: 'hc-1', field: 'city', operator: 'eq', value: 'Antalya', label: 'Antalya' },
    { id: 'hc-2', field: 'price_per_night', operator: 'lte', value: 2500, label: '≤ ₺2.500 / night' },
  ],
  softPreferences: [
    { id: 'sp-1', field: 'sea_view', value: true, rank: 1, label: 'Sea view' },
    { id: 'sp-2', field: 'breakfast', value: true, rank: 2, label: 'Breakfast included' },
  ],
  allowedActions: ['search', 'compare', 'book', 'share_data'],
  partiesInScope: [{ id: 'hotel', name: 'The hotel', kind: 'organisation' }],
  shareableData: [
    { field: 'phone', recipients: ['hotel'] },
    { field: 'email', recipients: ['hotel'] },
  ],
  documents: [],
  amountCap: 5000,
  validFor: 'task',
  validUntil: '2026-12-07T23:59:00+03:00',
  condition: 'B',
  requestLanguage: 'en',
  documentLanguage: 'en',
  createdAt: '2026-11-30T10:00:00+03:00',
});

const fieldsOf = (input: unknown) => {
  const result = validateTaskDefinition(input);
  return result.ok ? [] : result.errors.map((e) => e.field);
};

describe('validateTaskDefinition (BM-004)', () => {
  it('accepts a complete task', () => {
    expect(validateTaskDefinition(antalyaTrip()).ok).toBe(true);
  });

  it('Given a task without goal, when it is validated, then validation fails with field "goal"', () => {
    const { goal: _goal, ...withoutGoal } = antalyaTrip();
    const result = validateTaskDefinition(withoutGoal);
    expect(result.ok).toBe(false);
    expect(fieldsOf(withoutGoal)).toContain('goal');
  });

  it('rejects an empty goal', () => {
    expect(fieldsOf({ ...antalyaTrip(), goal: '   ' })).toContain('goal');
  });

  it('rejects an unknown action', () => {
    expect(fieldsOf({ ...antalyaTrip(), allowedActions: ['search', 'teleport'] })).toContain('allowedActions[1]');
  });

  it('rejects an amount cap outside ₺0–₺10.000', () => {
    expect(fieldsOf({ ...antalyaTrip(), amountCap: 12000 })).toContain('amountCap');
    expect(fieldsOf({ ...antalyaTrip(), amountCap: -1 })).toContain('amountCap');
  });

  it('rejects shared data for a recipient that is not in scope', () => {
    const task = { ...antalyaTrip(), shareableData: [{ field: 'phone', recipients: ['airline'] }] };
    expect(fieldsOf(task)).toContain('shareableData[0].recipients');
  });

  it('rejects shared data when "share_data" is not an allowed action', () => {
    const task = { ...antalyaTrip(), allowedActions: ['search', 'book'] };
    expect(fieldsOf(task)).toContain('allowedActions');
  });

  it('rejects soft preferences that are not ordered by rank', () => {
    const task = antalyaTrip();
    task.softPreferences.reverse();
    expect(fieldsOf(task)).toContain('softPreferences');
  });

  it('needs validUntil unless validFor is "always"', () => {
    expect(fieldsOf({ ...antalyaTrip(), validUntil: null })).toContain('validUntil');
    expect(fieldsOf({ ...antalyaTrip(), validFor: 'always', validUntil: null })).toEqual([]);
  });
});

describe('applyProfileDefaults (BM-004)', () => {
  it('never adds an allowed action from the profile', () => {
    const task = { ...antalyaTrip(), allowedActions: ['search' as const] , shareableData: [] };
    const profile = { allowedActions: ['pay'], documents: ['CV_en.pdf'] } as never;
    const merged = applyProfileDefaults(task, profile);
    expect(merged.allowedActions).toEqual(['search']);
    expect(merged.documents).toEqual(['CV_en.pdf']);
  });

  it('does not override what the user said', () => {
    const task = antalyaTrip();
    const merged = applyProfileDefaults(task, { softPreferences: [], documentLanguage: 'tr' });
    expect(merged.softPreferences).toEqual(task.softPreferences);
    expect(merged.documentLanguage).toBe('en');
  });
});

describe('isWithinAuthority (BM-004)', () => {
  it('allows a booking under the cap and blocks one over it', () => {
    expect(isWithinAuthority(antalyaTrip(), 'book', 4000)).toBe(true);
    expect(isWithinAuthority(antalyaTrip(), 'book', 6000)).toBe(false);
  });

  it('blocks payment when "pay" is not allowed', () => {
    expect(isWithinAuthority(antalyaTrip(), 'pay', 100)).toBe(false);
  });
});
