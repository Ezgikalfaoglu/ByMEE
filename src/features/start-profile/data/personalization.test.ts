import { readLog, resetLog } from '@/execution';
import { readLearned, resetLearned, saveLearned } from '@/features/authority/data/learned.mock';
import { dismissInsight, displayInsight, displayLearnedItem, displayRule, displaySourceItem, forgetLearnedItem, rankOptions, readInsights, readLearnedItems, readRules, readSourceItems, resetPersonalization, saveDecisionValue } from './personalization';

describe('Sprint 6–7 personalization data', () => {
  beforeEach(() => { resetPersonalization(); resetLearned(); resetLog(); jest.useRealTimers(); });

  it('forgets a preference in the shared learned store and writes one activity entry', () => {
    const remote = saveLearned('Prefers aisle seats', 'Task Antalya trip');
    expect(readLearnedItems().some((item) => item.id === remote.id)).toBe(true);
    expect(forgetLearnedItem(remote.id)).toBe(true);
    expect(readLearned().some((item) => item.id === remote.id)).toBe(false);
    expect(readLearnedItems().some((item) => item.id === remote.id)).toBe(false);
    expect(readLog().filter((entry) => entry.title.includes('Prefers aisle seats'))).toHaveLength(1);
  });

  it('hides a dismissed insight for seven days and reveals it after the window', () => {
    const start = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(start);
    dismissInsight('save');
    expect(readInsights(start + 7 * 24 * 60 * 60 * 1000 - 1).some((item) => item.id === 'save')).toBe(false);
    expect(readInsights(start + 7 * 24 * 60 * 60 * 1000).some((item) => item.id === 'save')).toBe(true);
    jest.restoreAllMocks();
  });

  it('changes the local option order when slider preferences change', () => {
    const priceFirst = rankOptions([0, 60, 25])[0].id;
    saveDecisionValue(0, 100);
    const comfortFirst = rankOptions()[0].id;
    expect(priceFirst).not.toBe(comfortFirst);
  });

  it('localizes all seeded personalization content for Turkish', () => {
    expect(displayLearnedItem(readLearnedItems()[0], true).text).toBe('08.00’den önce uçuş olmasın');
    expect(displaySourceItem(readSourceItems()[0], true).detail).toContain('Salt okunur');
    expect(displayRule(readRules()[0], true).condition).toContain('Fiyat');
    expect(displayInsight(readInsights()[0], true).amount).toContain('tasarruf');
  });
});
