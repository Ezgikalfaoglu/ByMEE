import { act, render, screen } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { resetMockConfig, setMockDelay } from '@/services';
import { answerQuestion, getQuestion, resetQuestionsMock } from '@/features/authority/data/questions.mock';
import { resetActionsMock } from '@/features/authority/data/actions.mock';
import { resetExecutor } from '@/execution/executor';
import { listMyTasks, setMyTasks } from '@/features/task-tools/data/myTasks.mock';
import { LivePlanScreen } from '../screens/LivePlanScreen';
import { approveAction, getAction } from '@/features/authority/data/actions.mock';
import { getResult, isTaskResultVerified, resetResultMock } from '@/features/authority/data/result.mock';
import { advancePlan, getAgents, getPlan, progressOf, resetPlanMock, restartPlan, setPlanAutoAdvance } from './plan.mock';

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
  resetResultMock();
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

  it('the task plans move by themselves too, so a demo task never stops halfway', async () => {
    setPlanAutoAdvance(true);
    const start = Date.now();
    const now = jest.spyOn(Date, 'now');
    try {
      now.mockReturnValue(start);
      await getPlan('task-kadikoy');
      now.mockReturnValue(start + 60_000);
      const plan = (await getPlan('task-kadikoy')).data;
      expect(plan.steps.find((s) => s.id === 'kad-3')?.status).toBe('done');
      expect(plan.steps.find((s) => s.id === 'kad-4')?.status).toBe('waiting');
    } finally {
      now.mockRestore();
      setPlanAutoAdvance(false);
    }
  });

  it.each([
    ['task-internship', 'send-intern', 'Send the application to Acme', 'Application sent'],
    ['task-kadikoy', 'book-kadikoy', 'Book the table', 'Table booked'],
    ['task-izmir-bus', 'pay-izmir', 'Buy the ticket', 'Ticket bought'],
    ['task-flat', 'send-flat-viewings', 'Add the viewings to your calendar', 'Viewings arranged'],
  ])('%s plays through its own approval to its own ending', async (taskId, actionId, lastStep, kind) => {
    // Runs until the step that needs you; it waits for this task's own approval.
    for (let i = 0; i < 6; i++) advancePlan(taskId);
    let plan = (await getPlan(taskId)).data;
    const waiting = plan.steps.find((s) => s.status === 'waiting');
    expect(waiting?.actionId).toBe(actionId);
    const request = (await getAction(actionId)).data;
    expect(request.taskId).toBe(taskId);
    expect(request.summary).not.toMatch(/Kervan|Antalya/);
    expect(isTaskResultVerified(taskId)).toBe(false);

    await approveAction(actionId, 'tap');
    for (let i = 0; i < 6; i++) advancePlan(taskId);
    plan = (await getPlan(taskId)).data;
    expect(plan.steps.every((s) => s.status === 'done')).toBe(true);
    expect(plan.steps[plan.steps.length - 1].title).toBe(lastStep);
    expect(isTaskResultVerified(taskId)).toBe(true);
    const result = (await getResult(taskId)).data;
    expect(result.verified).toBe(true);
    expect(result.booking.kind).toBe(kind);
    expect(JSON.stringify(result)).not.toMatch(/Kervan|Antalya/);
  });

  it('the internship shows 3 cover letters to read once they are written', async () => {
    expect((await getPlan('task-internship')).data.found?.map((f) => f.id)).toEqual(['acme-intern']);
    advancePlan('task-internship');
    const found = (await getPlan('task-internship')).data.found ?? [];
    expect(found.filter((f) => f.kind === 'letter').map((f) => f.id)).toEqual(['letter-project', 'letter-short', 'letter-team']);
    expect(found.find((f) => f.id === 'letter-project')?.body).toContain('Dear Acme Software team');
    expect((await getPlan('task-internship', 'tr')).data.found?.find((f) => f.id === 'letter-short')?.body).toContain('Sayın Acme Software ekibi');
  });

  it('restarting a task plan starts from its own plan', async () => {
    expect(restartPlan('task-flat').title).toBe('2+1 flat in Çankaya');
  });

  it("23 · Agents shows the task's own steps, not the Antalya sample texts", async () => {
    const { data } = await getAgents('task-kadikoy', 'en');
    expect(data.agents.find((a) => a.name === 'calendar')?.lastAction).toBe('Saturday 20:00 is free');
    expect(JSON.stringify(data)).not.toMatch(/Jun 12|TK 2412|hotels/);
  });

  it('opening the answered internship shows the internship plan at 3/5', async () => {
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
    expect(screen.getByText('/5')).toBeTruthy();
    expect(screen.getByText('Writing the cover letter')).toBeTruthy();
    expect(screen.queryByText('Antalya trip')).toBeNull();
    await screen.unmount();
  });
});

describe('Picking a cover letter (17 Dec)', () => {
  it('the approval and the result name the letter she picked', async () => {
    const { chooseOption } = jest.requireActual<typeof import('./plan.mock')>('./plan.mock');
    for (let i = 0; i < 3; i++) advancePlan('task-internship');
    await chooseOption('task-internship', 'letter-short');
    expect((await getAction('send-intern')).data.what).toBe('Application, CV and Cover letter B · short');
    const found = (await getPlan('task-internship')).data.found ?? [];
    expect(found.filter((f) => f.kind === 'letter' && f.best).map((f) => f.id)).toEqual(['letter-short']);
    await approveAction('send-intern', 'tap');
    for (let i = 0; i < 4; i++) advancePlan('task-internship');
    expect((await getResult('task-internship')).data.items).toEqual([{ label: 'Cover letter', value: 'Cover letter B · short' }]);
  });
});
