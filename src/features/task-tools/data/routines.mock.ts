/**
 * 47 · Workflow discovery (BM-078, Eda) data: the sample order history and workflowService.discover().
 *
 * Figma 47: "Friday dinner", 6 Fridays in a row on Yemeksepeti around 19:00, Kadıköy Pide or Çiya,
 * ₺350 to ₺450, always with ayran. The other orders are not routines (fewer than 4 alike in 6 weeks).
 * Same "now" as the sample mailbox (29, 31): 8 Dec 2026.
 */

import { bi, type Bi } from '@/features/authority/lib/localize';
import { clone, run, type Result } from '@/services';
import { translate } from '@/i18n';
import { detectRoutines, routineSteps, routineTitle, type Order, type RoutineDraft } from '../lib/routines';
import { INBOX_NOW } from './inbox.mock';
import { createWorkflowNow, type Workflow } from './workflows.mock';

export const ROUTINES_NOW = INBOX_NOW;
/** "Not now" hides the routine for 30 days (v6.3 anatomy 8). */
export const HIDE_DAYS = 30;

const ayran = bi('ayran', 'ayran');
const friday = (id: string, date: string, time: string, restaurant: string, amount: number, main: Bi): Order => ({
  id,
  at: `${date}T${time}:00+03:00`,
  app: 'Yemeksepeti',
  restaurant,
  amount,
  items: [main, ayran],
});

export const ORDERS: Order[] = [
  friday('o-1030', '2026-10-30', '19:05', 'Kadıköy Pide', 360, bi('Kıymalı pide', 'Kıymalı pide')),
  friday('o-1106', '2026-11-06', '18:50', 'Çiya', 445, bi('Kebab plate', 'Kebap tabağı')),
  friday('o-1113', '2026-11-13', '19:10', 'Kadıköy Pide', 380, bi('Cheese pide', 'Kaşarlı pide')),
  friday('o-1120', '2026-11-20', '19:00', 'Kadıköy Pide', 355, bi('Kıymalı pide', 'Kıymalı pide')),
  friday('o-1127', '2026-11-27', '19:20', 'Çiya', 420, bi('Kebab plate', 'Kebap tabağı')),
  friday('o-1204', '2026-12-04', '18:55', 'Kadıköy Pide', 410, bi('Mixed pide', 'Karışık pide')),
  // Not routines: two Tuesday lunches, one Sunday breakfast, and a Friday dinner from before the 6 weeks.
  { id: 'o-1117', at: '2026-11-17T12:40:00+03:00', app: 'Getir', restaurant: 'Simit Sarayı', amount: 140, items: [bi('Simit', 'Simit')] },
  { id: 'o-1201', at: '2026-12-01T12:30:00+03:00', app: 'Getir', restaurant: 'Simit Sarayı', amount: 150, items: [bi('Simit', 'Simit')] },
  { id: 'o-1122', at: '2026-11-22T10:15:00+03:00', app: 'Yemeksepeti', restaurant: 'Van Kahvaltı Evi', amount: 520, items: [bi('Breakfast', 'Kahvaltı')] },
  friday('o-1009', '2026-10-09', '19:00', 'Kadıköy Pide', 340, bi('Kıymalı pide', 'Kıymalı pide')),
];

let orders: Order[] = clone(ORDERS);
const hiddenUntil = new Map<string, number>();

export function resetRoutinesMock(next: Order[] = ORDERS) {
  orders = clone(next);
  hiddenUntil.clear();
}

export type DiscoverView = { state: 'ready'; routine: RoutineDraft } | { state: 'none' };

/** The routine to show: the one asked for (10 For you passes its id), else the most frequent visible one. */
export function discoverNow(routineId?: string, now: Date = ROUTINES_NOW): DiscoverView {
  const visible = detectRoutines(orders, now).filter((r) => (hiddenUntil.get(r.id) ?? 0) <= now.getTime());
  const routine = (routineId && visible.find((r) => r.id === routineId)) || visible[0];
  return routine ? { state: 'ready', routine } : { state: 'none' };
}

/** workflowService.discover() */
export function discover(routineId?: string): Promise<Result<DiscoverView>> {
  return run('tools', () => discoverNow(routineId));
}

/** "Not now": hides this routine for 30 days. Not logged (nothing was done). */
export function hideRoutine(routineId: string, now: Date = ROUTINES_NOW) {
  hiddenUntil.set(routineId, now.getTime() + HIDE_DAYS * 86_400_000);
}

/** "Automate it": workflowService.create() from the routine, with its name and steps in both languages. */
export function automateRoutine(routine: RoutineDraft): Promise<Result<Workflow>> {
  const en = (key: string, vars?: Record<string, string | number>) => translate('en', key, vars);
  const tr = (key: string, vars?: Record<string, string | number>) => translate('tr', key, vars);
  const stepsEn = routineSteps(routine, 'en', en);
  const stepsTr = routineSteps(routine, 'tr', tr);
  const steps = stepsEn.map((s, i) => bi(s, stepsTr[i]));
  return run('tools', () =>
    createWorkflowNow({
      routineId: routine.id,
      name: bi(routineTitle(routine, 'en', en), routineTitle(routine, 'tr', tr)),
      source: 'discovered',
      app: routine.app,
      trigger: { kind: 'weekly', weekday: routine.weekday, at: routine.suggestAt },
      steps,
      pays: true,
      spend: routine.spend,
    }),
  );
}
