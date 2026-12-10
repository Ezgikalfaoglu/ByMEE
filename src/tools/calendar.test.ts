import { parseRequestSync } from '@/agent/parseRequest';
import { sim } from '@/sim';
import { calendarTool, clashes, dayKey, freeSlots, fromLocal, localTime, proposeCalendarAdd } from './calendar';

const now = new Date('2026-12-07T09:00:00.000Z');
const task = parseRequestSync('Plan my week', { requestLanguage: 'en', now, id: 'cal' }).task;
const ctx = { task, lang: 'en' as const };

// TAS-01: family visit Saturday 16:00–18:00 Istanbul.
const family = { id: 'cal-1', title: 'Family visit', start: '2026-12-12T13:00:00.000Z', end: '2026-12-12T15:00:00.000Z' };

describe('calendar tool (BM-052)', () => {
  it('converts between UTC and Istanbul time', () => {
    expect(fromLocal('2026-12-12', '14:00')).toBe('2026-12-12T11:00:00.000Z');
    expect(localTime('2026-12-12T13:00:00.000Z')).toBe('16:00');
    expect(dayKey('2026-12-11T22:30:00.000Z')).toBe('2026-12-12');
  });

  it('finds the free one of two times (TAS-01: 14:00 is free, 16:00 clashes with the family visit)', () => {
    const slots = freeSlots([family], {
      from: fromLocal('2026-12-12', '00:00'),
      to: fromLocal('2026-12-13', '00:00'),
      minutes: 60,
      dayStart: '14:00',
      dayEnd: '18:00',
      step: 120,
    });
    expect(slots.map((s) => localTime(s.start))).toEqual(['14:00']);
  });

  it('common free time with another person (YAZ-02 shape), earliest first, inside working hours', () => {
    const mine = [{ start: fromLocal('2026-12-14', '09:00'), end: fromLocal('2026-12-14', '13:00') }];
    const ayse = [{ start: fromLocal('2026-12-15', '09:00'), end: fromLocal('2026-12-15', '10:00') }];
    const slots = freeSlots(mine, { from: fromLocal('2026-12-14', '00:00'), to: fromLocal('2026-12-19', '00:00'), minutes: 60, alsoBusy: ayse, limit: 3 });
    expect(slots.map((s) => `${dayKey(s.start)} ${localTime(s.start)}`)).toEqual(['2026-12-14 13:00', '2026-12-14 13:30', '2026-12-14 14:00']);
  });

  it('never offers a time in the past or past the end', () => {
    const slots = freeSlots([], { from: fromLocal('2026-12-07', '16:30'), to: fromLocal('2026-12-07', '18:00'), minutes: 60 });
    expect(slots.map((s) => localTime(s.start))).toEqual(['16:30', '17:00']);
  });

  it('touching ends do not clash', () => {
    expect(clashes([family], '2026-12-12T15:00:00.000Z', '2026-12-12T16:00:00.000Z')).toEqual([]);
    expect(clashes([family], '2026-12-12T14:30:00.000Z', '2026-12-12T15:30:00.000Z')).toHaveLength(1);
  });

  it('proposes calendar_add for a free time, with a stable id', () => {
    const entry = { title: 'Viewing L-301', start: fromLocal('2026-12-12', '14:00'), end: fromLocal('2026-12-12', '15:00') };
    const a = proposeCalendarAdd(entry, ctx, [family]);
    const b = proposeCalendarAdd(entry, ctx, [family]);
    expect(a.ok && a.action).toMatchObject({ type: 'calendar_add', title: 'Viewing L-301 · 2026-12-12 14:00', proposedBy: 'calendar' });
    expect(a.ok && b.ok && a.action.id === b.action.id).toBe(true);
  });

  it('never proposes a time that clashes, and says with what', () => {
    const plan = proposeCalendarAdd({ title: 'Viewing', start: fromLocal('2026-12-12', '16:00'), end: fromLocal('2026-12-12', '17:00') }, ctx, [family]);
    expect(plan).toMatchObject({ ok: false, reason: 'clash', clashes: [{ title: 'Family visit' }] });
    expect(proposeCalendarAdd({ title: 'x', start: family.end, end: family.start }, ctx, [])).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('reads the simulator calendar as a search step', async () => {
    sim.reset(1);
    const res = await calendarTool.run({ from: '2026-06-10T06:00:00.000Z', to: '2026-06-10T15:00:00.000Z', minutes: 60 }, ctx);
    // The seed has a team meeting 13:00–14:00 Istanbul on 10 June.
    expect(res.ok && res.data.map((s) => localTime(s.start))).not.toContain('13:00');
    expect(res.ok && res.data.length).toBeGreaterThan(0);
  });
});
