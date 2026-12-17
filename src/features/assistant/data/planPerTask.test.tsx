import { act, render, screen } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { resetMockConfig, setMockDelay } from '@/services';
import { answerQuestion, getQuestion, resetQuestionsMock } from '@/features/authority/data/questions.mock';
import { resetActionsMock } from '@/features/authority/data/actions.mock';
import { resetExecutor } from '@/execution/executor';
import { listMyTasks, setMyTasks } from '@/features/task-tools/data/myTasks.mock';
import { LivePlanScreen } from '../screens/LivePlanScreen';
import { getAgents, getPlan, progressOf, resetPlanMock, restartPlan, setPlanAutoAdvance } from './plan.mock';

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetPlanMock();
  resetExecutor();
  resetActionsMock();
  resetQuestionsMock();
  setMyTasks(null);
});

describe('22 · Live plan: each task opens its own plan (phone test, 17 Dec)', () => {
  it.each([
    ['task-internship', 'Internship application', 'Staj başvurusu'],
    ['task-kadikoy', 'Table in Kadıköy', "Kadıköy'de masa"],
    ['task-izmir-bus', 'Bus to İzmir', 'İzmir otobüsü'],
    ['task-flat', '2+1 flat in Çankaya', "Çankaya'da 2+1 ev"],
  ])('%s shows its own plan, not the Antalya trip', async (id, en, tr) => {
    const { data } = await getPlan(id, 'en');
    expect(data.title).toBe(en);
    expect(data.taskId).toBe(id);
    expect(JSON.stringify(data)).not.toMatch(/Antalya|Kervan|hotel/);
    expect((await getPlan(id, 'tr')).data.title).toBe(tr);
  });

  it("each running card's step counter matches its plan", async () => {
    const { data: q } = await getQuestion('task-internship', 'en');
    await answerQuestion(q.id, 'cv-en');
    const cards = (await listMyTasks()).data.filter((t) => t.group === 'running' && t.id !== 'task-antalya');
    expect(cards.map((c) => c.id)).toEqual(expect.arrayContaining(['task-internship', 'task-kadikoy', 'task-izmir-bus', 'task-flat']));
    for (const card of cards) {
      const { done, total } = progressOf((await getPlan(card.id)).data);
      expect([card.id, done, total]).toEqual([card.id, card.step, card.totalSteps]);
    }
  });

  it('other ids still get the Antalya sample', async () => {
    expect((await getPlan('demo')).data.title).toBe('Antalya trip');
    expect((await getPlan('task-antalya')).data.title).toBe('Antalya trip');
    expect((await getPlan('constructor')).data.title).toBe('Antalya trip');
  });

  it('the task plans do not move by themselves, so they stay in step with their cards', async () => {
    setPlanAutoAdvance(true);
    const start = Date.now();
    const now = jest.spyOn(Date, 'now');
    try {
      now.mockReturnValue(start);
      const before = progressOf((await getPlan('task-kadikoy')).data);
      const sampleBefore = progressOf((await getPlan('demo')).data);
      now.mockReturnValue(start + 60_000);
      expect(progressOf((await getPlan('task-kadikoy')).data)).toEqual(before);
      // The Antalya sample still moves, as before.
      expect((await getPlan('demo')).data.now?.prices.every((p) => p.price !== null)).toBe(true);
      expect(sampleBefore.total).toBe(5);
    } finally {
      now.mockRestore();
      setPlanAutoAdvance(false);
    }
  });

  it('restarting a task plan starts from its own plan', async () => {
    expect(restartPlan('task-flat').title).toBe('2+1 flat in Çankaya');
  });

  it("23 · Agents shows the task's own steps, not the Antalya sample texts", async () => {
    const { data } = await getAgents('task-kadikoy', 'en');
    expect(data.agents.find((a) => a.name === 'calendar')?.lastAction).toBe('Saturday 20:00 is free');
    expect(JSON.stringify(data)).not.toMatch(/Jun 12|TK 2412|hotels/);
  });

  it('opening the answered internship shows the internship plan at 3/4', async () => {
    await render(
      <I18nProvider initialLang="en">
        <LivePlanScreen
          taskId="task-internship"
          pollIntervalMs={100000}
          onBack={jest.fn()} onAgents={jest.fn()} onApprove={jest.fn()} onLogEntry={jest.fn()} onChangePlan={jest.fn()}
          onStop={jest.fn()} onCompleted={jest.fn()} onPlanChanged={jest.fn()} onNoValidOption={jest.fn()} onNeedsApproval={jest.fn()}
        />
      </I18nProvider>,
    );
    await screen.findByTestId('timeline');
    await act(async () => {});
    expect(screen.getByText('Internship application')).toBeTruthy();
    expect(screen.getByText('/4')).toBeTruthy();
    expect(screen.getByText('Writing the cover letter')).toBeTruthy();
    expect(screen.queryByText('Antalya trip')).toBeNull();
    await screen.unmount();
  });
});
