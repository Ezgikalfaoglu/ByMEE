import { translate } from '@/i18n';
import { bi } from '@/features/authority/lib/localize';
import { ORDERS, ROUTINES_NOW } from '../data/routines.mock';
import { automateLine, detectRoutines, frequencyLine, mealOf, routineSteps, routineTitle, trAt, type Order } from './routines';

const tEn = (k: string, v?: Record<string, string | number>) => translate('en', k, v);
const tTr = (k: string, v?: Record<string, string | number>) => translate('tr', k, v);

describe('47 · Workflow discovery routines (BM-078)', () => {
  it('the sample orders give one routine: Friday dinner, as in Figma 47', () => {
    const routines = detectRoutines(ORDERS, ROUTINES_NOW);
    expect(routines).toHaveLength(1);
    const r = routines[0];
    expect(r).toMatchObject({ id: 'friday-dinner', app: 'Yemeksepeti', weekday: 5, meal: 'dinner', times: 6, streak: 6, usualTime: '19:00', suggestAt: '18:45', restaurants: ['Kadıköy Pide', 'Çiya'], spend: { min: 350, max: 450 } });
    expect(routineTitle(r, 'en', tEn)).toBe('Friday dinner');
    expect(frequencyLine(r, 'en', tEn)).toBe('You did this 6 Fridays in a row.');
    expect(routineSteps(r, 'en', tEn)).toEqual(['Open Yemeksepeti around 19:00', 'Pick Kadıköy Pide or Çiya', 'Spend ₺350 to ₺450', 'Add ayran']);
    expect(automateLine(r, 'en', tEn)).toBe("Every Friday at 18:45 I'll suggest your usual order. You confirm with one tap.");
  });

  it('in Turkish', () => {
    const [r] = detectRoutines(ORDERS, ROUTINES_NOW);
    expect(routineTitle(r, 'tr', tTr)).toBe('Cuma akşam yemeği');
    expect(frequencyLine(r, 'tr', tTr)).toBe('Bunu 6 cuma üst üste yaptın.');
    expect(routineSteps(r, 'tr', tTr)).toEqual(['Yemeksepeti uygulamasını saat 19:00 civarında aç', 'Kadıköy Pide ya da Çiya seç', '₺350 ile ₺450 arası harca', 'Ayran ekle']);
    expect(automateLine(r, 'tr', tTr)).toBe("Her cuma saat 18:45'te her zamanki siparişini öneririm. Tek dokunuşla onaylarsın.");
  });

  it('4 similar orders in 6 weeks make a routine; 3 do not; older orders do not count', () => {
    const o = (id: string, date: string): Order => ({ id, at: `${date}T13:00:00+03:00`, app: 'Getir', restaurant: 'Simit Sarayı', amount: 120, items: [bi('Simit', 'Simit')] });
    const three = [o('a', '2026-11-03'), o('b', '2026-11-10'), o('c', '2026-11-24')];
    expect(detectRoutines(three, ROUTINES_NOW)).toEqual([]);
    expect(detectRoutines([...three, o('old', '2026-10-13')], ROUTINES_NOW)).toEqual([]);
    const [r] = detectRoutines([...three, o('d', '2026-12-01')], ROUTINES_NOW);
    expect(r).toMatchObject({ id: 'tuesday-lunch', times: 4, streak: 2 });
    // not every week → said as "times in the last 6 weeks"
    expect(frequencyLine(r, 'en', tEn)).toBe('You did this 4 times in the last 6 weeks.');
    expect(frequencyLine(r, 'tr', tTr)).toBe('Bunu son 6 haftada 4 kez yaptın.');
    expect(routineSteps(r, 'en', tEn)).toEqual(['Open Getir around 13:00', 'Pick Simit Sarayı', 'Spend ₺100 to ₺150', 'Add Simit']);
  });

  it('meals and the Turkish ending after a time', () => {
    expect([mealOf(9 * 60), mealOf(12 * 60), mealOf(19 * 60)]).toEqual(['breakfast', 'lunch', 'dinner']);
    expect(['18:45', '19:00', '18:30', '08:15', '12:00', '20:40', '21:06'].map(trAt)).toEqual(["18:45'te", "19:00'da", "18:30'da", "08:15'te", "12:00'de", "20:40'ta", "21:06'da"]);
  });
});
