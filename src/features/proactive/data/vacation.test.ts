import { readProposal } from '@/execution';
import { connectGlobalPermissions, disconnectGlobalPermissions } from '@/execution/globalPermissions';
import { readLog } from '@/execution/log';
import { resetExecutor } from '@/execution/executor';
import { resetMode } from '@/execution/mode';
import { approveAction, resetActionsMock } from '@/features/authority/data/actions.mock';
import { forgetLearnedItem, resetPersonalization } from '@/features/start-profile/data/personalization';
import { bookHoliday, cancelBooking, ranking, readAgent, resetVacationAgent, restartVacationAgent, setMandate, syncBooking } from './vacation';

beforeEach(() => {
  resetMode();
  resetExecutor();
  resetActionsMock();
  resetPersonalization();
  resetVacationAgent();
  setMandate({ on: false }); // the decision path; the advance OK has its own tests at the end
});

it('does the groundwork alone and ends with one decision; asking the hotels went through the executor', async () => {
  await restartVacationAgent({ instant: true });
  const s = readAgent();
  expect(s.phase).toBe('ready');
  expect(s.steps).toHaveLength(8);
  expect(s.steps.map((x) => x.source)).toEqual(['email', 'interests', 'learned', 'search', 'email', 'email', 'price', 'learned']);
  expect(s.pickId).toBe('mavi-koy');
  expect(readProposal('vacation-ask-mavi-koy')?.status).toBe('done'); // allowed: a hotel of this task
});

it('uses what it learned: forget "free cancellation" and the cheaper pension with no free cancellation wins', () => {
  expect(ranking().pick.id).toBe('mavi-koy');
  forgetLearnedItem('money-3');
  expect(ranking().pick.id).toBe('liman');
});

it('booking is the only step that needs Elif; after 37 Beemy adds the trip to the calendar itself', async () => {
  await restartVacationAgent({ instant: true });
  const out = await bookHoliday('mavi-koy');
  expect(out.kind).toBe('approve');
  expect(readAgent().phase).toBe('waiting_payment');
  await approveAction(out.actionId, 'slide');
  await syncBooking();
  expect(readAgent().phase).toBe('booked');
  expect(readProposal('vacation-cal-mavi-koy')?.status).toBe('done');
  expect(readAgent().steps.at(-1)?.title.tr).toBe('Rezerve ettim, takvimine ekledim');
});

describe('v2: an OK in advance (budget and free cancellation), so Beemy does not ask', () => {
  beforeEach(() => setMandate({ on: true }));

  it('books inside the limits on its own, through the executor, adds the calendar entry and says it can undo', async () => {
    await restartVacationAgent({ instant: true });
    const s = readAgent();
    expect(s.phase).toBe('booked');
    expect(s.auto).toBe(true);
    expect(s.bookedId).toBe('mavi-koy');
    expect(readProposal('vacation-book-mavi-koy')?.status).toBe('done'); // allowed by the rule, no 37
    expect(readProposal('vacation-cal-mavi-koy')?.status).toBe('done');
    expect(s.steps[0].title.tr).toBe('İznin onaylandı, ben de başladım');
    expect(s.steps.at(-1)?.title.tr).toBe('Verdiğin yetkiyle rezerve ettim, takvimine ekledim');
  });

  it('undo cancels for free and hands the choice back', async () => {
    await restartVacationAgent({ instant: true });
    expect(await cancelBooking()).toBe(true);
    const s = readAgent();
    expect(s.phase).toBe('ready');
    expect(s.bookedId).toBeNull();
    expect(s.steps.at(-1)?.id).toBe('cancelled');
    expect(await cancelBooking()).toBe(false);
  });

  it('outside the limits it still asks: a lower budget means one decision', async () => {
    setMandate({ limit: 10000 });
    await restartVacationAgent({ instant: true });
    expect(readAgent().phase).toBe('ready');
    expect(readAgent().auto).toBe(false);
  });
});

it('v2: even when the app-wide setting says "ask over ₺5.000", the advance OK is recorded as Elif\'s approval', async () => {
  resetVacationAgent(); // advance OK on
  connectGlobalPermissions(() => ({ askOver: 5000, autoUpTo: 0, byType: { payments: 'ask', emails: 'auto', calendar: 'auto', share: 'ask', delete: 'ask' } }));
  try {
    await restartVacationAgent({ instant: true });
    expect(readAgent().phase).toBe('booked');
    expect(readProposal('vacation-book-mavi-koy')?.status).toBe('done');
    expect(readLog().some((e) => e.actionId === 'vacation-book-mavi-koy' && /in advance/i.test(JSON.stringify(e)))).toBe(true);
  } finally {
    disconnectGlobalPermissions();
  }
});
