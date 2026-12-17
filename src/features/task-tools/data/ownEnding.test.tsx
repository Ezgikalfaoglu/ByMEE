import { render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { resetMockConfig, setMockDelay } from '@/services';
import { resetExecutor } from '@/execution/executor';
import { getPlan, resetPlanMock, setPlanAutoAdvance } from '@/features/assistant/data/plan.mock';
import { getTask, resetTaskMock } from '@/features/assistant/data/task.mock';
import { isTaskResultVerified, resultOf, resetResultMock } from '@/features/authority/data/result.mock';
import { resetActionsMock } from '@/features/authority/data/actions.mock';
import { TaskCompletedScreen } from '@/features/authority/screens/TaskCompletedScreen';
import { DONE_TASKS } from './doneTasks';
import { listMyTasks, setMyTasks } from './myTasks.mock';

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});

const NOT_ANTALYA = /Antalya|Kervan|hotel|otel/i;

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetPlanMock();
  setPlanAutoAdvance(false);
  resetTaskMock();
  resetResultMock();
  resetExecutor();
  resetActionsMock();
  setMyTasks(null);
});

describe('Every task has its own ending (phone test, 17 Dec)', () => {
  it('My tasks "Done" cards show how each task ended', async () => {
    const { data } = await listMyTasks();
    const done = data.filter((t) => t.group === 'done');
    expect(done.map((t) => t.id)).toEqual(DONE_TASKS.map((t) => t.id));
    expect(done[0].detail).toEqual({ en: 'Booked for Tuesday 10:30', tr: 'Salı 10.30 için randevu alındı' });
  });

  it.each(DONE_TASKS.map((t) => [t.id, t.title.en, t.ending.en] as const))('%s opens its own finished plan', async (id, title, ending) => {
    const { data } = await getPlan(id, 'en');
    expect(data.title).toBe(title);
    expect(data.steps.every((s) => s.status === 'done')).toBe(true);
    expect(data.steps[data.steps.length - 1].title).toBe(ending);
    expect(JSON.stringify(data)).not.toMatch(NOT_ANTALYA);
  });

  it('a finished task has its own result: verified, no payment, no Antalya booking', () => {
    const result = resultOf('task-done-1', undefined, 'en');
    expect(result).toEqual(
      expect.objectContaining({ title: 'Dentist appointment', verified: true, ending: 'done', paid: null, saved: null, items: [], learnedFact: null }),
    );
    expect(result.booking.dates).toBe('Booked for Tuesday 10:30');
    expect(resultOf('task-done-1', undefined, 'tr').title).toBe('Diş hekimi randevusu');
    expect(isTaskResultVerified('task-done-1')).toBe(true);
    // The Antalya trip still waits for its booking record (honest results).
    expect(isTaskResultVerified('task-antalya')).toBe(false);
    expect(isTaskResultVerified('demo')).toBe(false);
  });

  it('44 shows the finished task, without Paid or the Antalya booking', async () => {
    const Wrapper = ({ children }: { children: ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>;
    const h = { onNotVerified: jest.fn(), onSeeLog: jest.fn(), onHome: jest.fn(), onReceipt: jest.fn(), onLearned: jest.fn() };
    await render(<TaskCompletedScreen taskId="task-done-3" {...h} />, { wrapper: Wrapper });
    await screen.findByText('Done!');
    expect(screen.getByText('Movers for 19 December: done. I saved you 90 min of work.')).toBeTruthy();
    expect(screen.getByText('Movers booked for 19 Dec, 09:00')).toBeTruthy();
    expect(screen.queryByText('Paid')).toBeNull();
    expect(screen.queryByText(/Antalya|Kervan/)).toBeNull();
    expect(h.onNotVerified).not.toHaveBeenCalled();
    await screen.unmount();
  });

  it.each([
    ['task-internship', 'Internship application', 'Apply to the Acme Software internship'],
    ['task-kadikoy', 'Table in Kadıköy', 'Dinner table in Kadıköy'],
    ['task-izmir-bus', 'Bus to İzmir', 'Bus ticket to İzmir'],
    ['task-flat', '2+1 flat in Çankaya', 'Rent a 2+1 flat in Çankaya'],
    ['task-done-7', 'Train to Eskişehir', 'Train to Eskişehir'],
  ])('"Change the plan" (21) on %s shows its own summary', async (id, title, goal) => {
    const { data } = await getTask(id, 'en');
    expect(data.id).toBe(id);
    expect(data.title).toBe(title);
    expect(data.goal).toBe(goal);
    expect(JSON.stringify(data)).not.toMatch(NOT_ANTALYA);
  });

  it('the Antalya task and unknown ids keep the Antalya weekend', async () => {
    expect((await getTask('task-antalya', 'en')).data.goal).toBe('Weekend in Antalya');
    expect((await getTask('demo', 'en')).data.goal).toBe('Weekend in Antalya');
    expect((await getTask('task-internship', 'tr')).data.title).toBe('Staj başvurusu');
  });
});
