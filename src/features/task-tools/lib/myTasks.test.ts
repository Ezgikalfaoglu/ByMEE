import { getAction } from '@/features/authority/data/actions.mock';
import { translate } from '@/i18n';
import { setMockDelay } from '@/services';
import { listMyTasks } from '../data/myTasks.mock';
import type { MyTask } from '../types';
import { countByGroup, initialGroup, summaryKey, taskHref, tasksInGroup, timeAgo } from './myTasks';

const task = (id: string, group: MyTask['group'], extra: Partial<MyTask> = {}): MyTask => ({
  id,
  group,
  title: { en: id, tr: id },
  detail: { en: '', tr: '' },
  updatedAt: '2026-12-07T10:00:00+03:00',
  ...extra,
});

describe('My tasks logic (BM-028)', () => {
  it('counts tasks per tab', () => {
    const counts = countByGroup([task('a', 'needs_you'), task('b', 'needs_you'), task('c', 'running'), task('d', 'done')]);
    expect(counts).toEqual({ needs_you: 2, running: 1, done: 1 });
  });

  it('writes the header as in Figma: "2 need you, 3 running"', () => {
    const counts = { needs_you: 2, running: 3, done: 12 };
    expect(translate('en', summaryKey(counts), { needs: 2, running: 3 })).toBe('2 need you, 3 running');
    expect(translate('en', summaryKey({ ...counts, needs_you: 1 }), { needs: 1, running: 3 })).toBe('1 needs you, 3 running');
    expect(translate('tr', summaryKey(counts), { needs: 2, running: 3 })).toBe('2 seni bekliyor, 3 sürüyor');
  });

  it('opens "Needs you" first, or "Running" when nothing waits', () => {
    expect(initialGroup({ needs_you: 1, running: 2, done: 0 })).toBe('needs_you');
    expect(initialGroup({ needs_you: 0, running: 2, done: 0 })).toBe('running');
  });

  it('sends each card to the right screen', () => {
    expect(taskHref(task('t1', 'needs_you', { action: 'approve' }))).toBe('/task/t1/approve');
    expect(taskHref(task('t1', 'needs_you', { action: 'approve', actionId: 'book-antalya' }))).toBe('/task/t1/approve?actionId=book-antalya');
    expect(taskHref(task('t2', 'needs_you', { action: 'answer' }))).toBe('/task/t2/question');
    expect(taskHref(task('t3', 'running'))).toBe('/task/t3');
    expect(taskHref(task('t4', 'done'))).toBe('/task/t4/result');
  });

  it('lists the newest task first', () => {
    const list = tasksInGroup(
      [task('old', 'running', { updatedAt: '2026-12-01T10:00:00Z' }), task('new', 'running', { updatedAt: '2026-12-05T10:00:00Z' })],
      'running',
    );
    expect(list.map((t) => t.id)).toEqual(['new', 'old']);
  });

  it('shows "2 min ago"', () => {
    const now = new Date('2026-12-07T10:02:00Z');
    const { key, n } = timeAgo('2026-12-07T10:00:00Z', now);
    expect(translate('en', key, { n: n! })).toBe('2 min ago');
    expect(timeAgo('2026-12-06T09:00:00Z', now).key).toBe('myTasks.time.yesterday');
  });
});

describe('20 → 36: the Antalya card opens its own approval', () => {
  it('36 shows the Kervan Hotel booking, not the internship sample', async () => {
    setMockDelay(0);
    const { data } = await listMyTasks();
    const antalya = data.find((t) => t.id === 'task-antalya')!;
    const actionId = new URLSearchParams(taskHref(antalya).split('?')[1]).get('actionId')!;
    const { data: request } = await getAction(actionId, 'tr');
    expect(request).toMatchObject({ kind: 'book', summary: 'Lara Kervan Otel · 12–15 Haz', to: 'Lara Kervan Otel · Antalya' });
  });
});
