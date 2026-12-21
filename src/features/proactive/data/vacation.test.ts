import { readProposal } from '@/execution';
import { resetExecutor } from '@/execution/executor';
import { resetMode } from '@/execution/mode';
import { approveAction, resetActionsMock } from '@/features/authority/data/actions.mock';
import { forgetLearnedItem, resetPersonalization } from '@/features/start-profile/data/personalization';
import { bookHoliday, ranking, readAgent, resetVacationAgent, restartVacationAgent, syncBooking } from './vacation';

beforeEach(() => {
  resetMode();
  resetExecutor();
  resetActionsMock();
  resetPersonalization();
  resetVacationAgent();
});

it('does the groundwork alone and ends with one decision; asking the hotels went through the executor', async () => {
  await restartVacationAgent({ instant: true });
  const s = readAgent();
  expect(s.phase).toBe('ready');
  expect(s.steps).toHaveLength(8);
  expect(s.steps.map((x) => x.source)).toEqual(['calendar', 'interests', 'learned', 'search', 'email', 'email', 'price', 'learned']);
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
