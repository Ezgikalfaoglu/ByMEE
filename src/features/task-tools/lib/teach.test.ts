import { bi } from '@/features/authority/lib/localize';
import { DEMO_SESSION } from '../data/teach.mock';
import { capturedSteps, clock, isSensitive, stepOf, type UserEvent } from './teach';

describe('48 · Teach by showing capture (BM-079)', () => {
  it('at 00:42 the sample gives Figma 48: three done steps and the current one', () => {
    const steps = capturedSteps(DEMO_SESSION, 42);
    expect(steps.slice(0, -1).map((s) => s.done.en)).toEqual(['Opened Trendyol', 'Searched “filter coffee 1 kg”', 'Sorted by price']);
    expect(steps[steps.length - 1].doing.en).toBe('Picking the cheapest with 4+ stars');
    expect(steps.map((s) => s.done.tr)).toEqual(['Trendyol açıldı', '“filter coffee 1 kg” arandı', 'Fiyata göre sıralandı', '4+ yıldızlı en ucuz ürün seçildi']);
  });

  it('typing in a password field records no step (v6.3 test scenario); card, CVV and IBAN too', () => {
    const typing = (field: 'password' | 'card' | 'cvv' | 'iban'): UserEvent => ({ at: 1, kind: 'type', field, label: bi('x', 'x'), text: 'secret123' });
    for (const field of ['password', 'card', 'cvv', 'iban'] as const) {
      expect(isSensitive(typing(field))).toBe(true);
      expect(stepOf(typing(field))).toBeNull();
      expect(capturedSteps([typing(field)], 10)).toEqual([]);
    }
    const all = JSON.stringify(capturedSteps(DEMO_SESSION, 999));
    expect(all).not.toContain('never-kept');
    expect(all).not.toMatch(/password|şifre|card number|kart/i);
  });

  it('a normal text field is a step; each step shows from its own second', () => {
    expect(stepOf({ at: 3, kind: 'type', field: 'text', label: bi('the address', 'adres') })?.done).toEqual({ en: 'Typed in the address', tr: 'adres yazıldı' });
    expect(capturedSteps(DEMO_SESSION, 1)).toEqual([]);
    expect(capturedSteps(DEMO_SESSION, 2).map((s) => s.done.en)).toEqual(['Opened Trendyol']);
    expect(capturedSteps(DEMO_SESSION, 11)).toHaveLength(1);
    expect(capturedSteps(DEMO_SESSION, 12)).toHaveLength(2);
  });

  it('the clock', () => {
    expect([clock(0), clock(42), clock(65), clock(725)]).toEqual(['00:00', '00:42', '01:05', '12:05']);
  });
});
