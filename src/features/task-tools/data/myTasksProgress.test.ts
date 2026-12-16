import { approveAction, resetActionsMock } from '@/features/authority/data/actions.mock';
import { answerQuestion, getQuestion, resetQuestionsMock } from '@/features/authority/data/questions.mock';
import { resetExecutor } from '@/execution/executor';
import { listMyTasks, setMyTasks } from './myTasks.mock';

const card = async (id: string) => (await listMyTasks()).data.find((t) => t.id === id)!;

describe('20 · My tasks follows approvals and answers (phone test, 17 Dec)', () => {
  beforeEach(() => { resetExecutor(); resetActionsMock(); resetQuestionsMock(); setMyTasks(null); });

  it('"Answer" on the internship asks about the CV, not the İzmir bus seat', async () => {
    const { data: q } = await getQuestion('task-internship', 'tr');
    expect(q.text).toBe('Hangi CV’yi göndereyim?');
    expect(q.options.map((o) => o.id)).toEqual(['cv-en', 'cv-tr', 'cv-both']);
    const { data: seat } = await getQuestion('task-izmir-bus', 'en');
    expect(seat.text).toBe('Window or aisle?');
  });

  it('the approved Antalya hotel moves from Needs you to Running', async () => {
    expect((await card('task-antalya')).group).toBe('needs_you');
    await approveAction('book-antalya', 'tap');
    const after = await card('task-antalya');
    expect(after.group).toBe('running');
    expect(after.action).toBeUndefined();
  });

  it('the answered internship question moves the task one step on', async () => {
    const { data: q } = await getQuestion('task-internship', 'en');
    await answerQuestion(q.id, 'cv-en');
    const after = await card('task-internship');
    expect(after.group).toBe('running');
    expect(after.step).toBe(3);
    expect(after.detail).toEqual({ en: 'Your answer: English CV', tr: 'Cevabın: İngilizce CV' });
  });
});
