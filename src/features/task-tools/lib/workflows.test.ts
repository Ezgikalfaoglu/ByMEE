import { translate } from '@/i18n';
import { SEED_WORKFLOWS, type Workflow } from '../data/workflows.mock';
import { dayTr, ordinalEn, triggerLine, workflowTags } from './workflows';

const tEn = (k: string, v?: Record<string, string | number>) => translate('en', k, v);
const tTr = (k: string, v?: Record<string, string | number>) => translate('tr', k, v);
const [friday, coffee, bills] = SEED_WORKFLOWS;

describe('49 · Learned workflows texts (BM-080)', () => {
  it('the three cards of Figma 49', () => {
    expect(SEED_WORKFLOWS.map((w) => [w.name.en, triggerLine(w, 'en', tEn), workflowTags(w, tEn)])).toEqual([
      ['Friday dinner', 'Fridays 18:45 · suggests your order', ['Ran 6 times', 'Asks before paying']],
      ['Coffee restock', 'When the 1 kg bag is almost empty', ['Ran 2 times', 'Under ₺700']],
      ['Monthly bill check', '1st of each month', ['Paused']],
    ]);
  });

  it('in Turkish', () => {
    expect([friday, coffee, bills].map((w) => [triggerLine(w, 'tr', tTr), workflowTags(w, tTr)])).toEqual([
      ['Cumaları 18:45 · siparişini önerir', ['6 kez çalıştı', 'Ödemeden önce sorar']],
      ['1 kg paket bitmek üzereyken', ['2 kez çalıştı', '₺700 altı']],
      ["Her ayın 1'i", ['Duraklatıldı']],
    ]);
  });

  it('a taught workflow that has not run yet; a weekly one that does not pay', () => {
    const taught: Workflow = { ...coffee, id: 'x', trigger: { kind: 'manual' }, limit: undefined, runs: 0 };
    expect([triggerLine(taught, 'en', tEn), workflowTags(taught, tEn)]).toEqual(['When you ask', ['Not run yet', 'Asks before paying']]);
    expect(workflowTags({ ...taught, runs: 1, pays: false }, tEn)).toEqual(['Ran once']);
    expect(triggerLine({ ...friday, pays: false }, 'en', tEn)).toBe('Fridays 18:45');
  });

  it('day numbers', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 30].map(ordinalEn)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '30th']);
    expect([1, 2, 3, 6, 9, 10, 15, 20, 28, 30].map(dayTr)).toEqual(["1'i", "2'si", "3'ü", "6'sı", "9'u", "10'u", "15'i", "20'si", "28'i", "30'u"]);
  });
});
