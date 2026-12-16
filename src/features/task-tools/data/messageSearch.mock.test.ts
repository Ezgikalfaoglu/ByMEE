import { configureExecutor, readProposals, resetExecutor } from '@/execution';
import { getAction } from '@/features/authority/data/actions.mock';
import { ruleFromAuthority } from '@/execution/policy';
import { setMockDelay } from '@/services';
import { addAnswerToCalendar, resetSearchMock, searchMessages, searchNow, SEARCH_TASK_ID } from './messageSearch.mock';

const answer = () => searchNow('When is my interview?', []).answer!;

beforeEach(() => {
  setMockDelay(0);
  resetExecutor();
  resetSearchMock();
  configureExecutor({ getRule: () => null, condition: 'B' });
});

describe('31 · Message search data (BM-076)', () => {
  it('search is read only: nothing goes to the executor', async () => {
    const { data } = await searchMessages('When is my interview?', []);
    expect(data.emails).toHaveLength(3);
    expect(readProposals()).toEqual([]);
  });

  it('"Add to calendar" goes through the calendar tool and the executor: no rule → approve on 36', async () => {
    const { data } = await addAnswerToCalendar(answer(), 'en', []);
    expect(data).toEqual({ kind: 'approve', actionId: 'calendar-mail-acme-confirmed' });
    expect(readProposals()[0].action).toMatchObject({ type: 'calendar_add', taskId: SEARCH_TASK_ID });
    const { data: request } = await getAction('calendar-mail-acme-confirmed', 'tr');
    expect([request.kind, request.summary, request.what]).toEqual(['add', 'Mülakat · Acme HR', '15 Ara · 10:00']);
  });

  it('with a rule that delegates calendar entries, it is added without asking (B); pressing again adds once', async () => {
    configureExecutor({ getRule: () => ruleFromAuthority({ taskId: SEARCH_TASK_ID, allowedActions: ['calendar_add'], amountCap: 0 }) });
    expect((await addAnswerToCalendar(answer(), 'en', [])).data.kind).toBe('added');
    await addAnswerToCalendar(answer(), 'en', []);
    expect(readProposals()).toHaveLength(1);
  });

  it('a clash with the calendar proposes nothing', async () => {
    const busy = [{ id: 'c1', title: 'Seminar', start: '2026-12-15T06:30:00.000Z', end: '2026-12-15T07:30:00.000Z' }];
    expect((await addAnswerToCalendar(answer(), 'en', busy)).data).toEqual({ kind: 'clash', with: 'Seminar' });
    expect(readProposals()).toEqual([]);
  });
});
