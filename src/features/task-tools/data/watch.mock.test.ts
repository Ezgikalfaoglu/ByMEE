import { configureExecutor, readProposals, resetExecutor } from '@/execution';
import { resetCondition, ruleFromAuthority, setCondition } from '@/execution/policy';
import { getAction } from '@/features/authority/data/actions.mock';
import { resetPersonalization, setRuleEnabled } from '@/features/start-profile/data/personalization';
import { setMockDelay } from '@/services';
import { sim } from '@/sim';
import { findOptions } from '@/tools/search';
import { watchlist } from '@/tools/tracking';
import { bookWatch, keepWatching, readAlertRules, readWatches, resetWatchMock, WATCH_TASK_ID } from './watch.mock';

const now = new Date('2026-12-16T12:00:00+03:00');

beforeEach(() => {
  setMockDelay(0);
  resetExecutor();
  resetCondition();
  resetPersonalization();
  watchlist.clear();
  resetWatchMock();
  configureExecutor({ now: () => now, getRule: () => null });
});

describe('27 · Price tracking data (BM-066)', () => {
  it('"Book it" proposes the payment; without a rule it goes to 37 with the payment details', async () => {
    const { data } = await bookWatch('watch-bus-izmir', 'en');
    expect(data).toEqual({ kind: 'approve', actionId: 'pay-watch-watch-bus-izmir', screen: 'approve-payment' });
    const proposal = readProposals()[0];
    expect(proposal.action).toMatchObject({ type: 'pay', amount: 620, recipient: 'Kamil Koç', taskId: WATCH_TASK_ID });
    expect(proposal.status).toBe('waiting');
    const { data: request } = await getAction(data.actionId, 'tr');
    expect(request.payment).toMatchObject({ amount: 620, seat: '14 · cam kenarı', leaves: 'Cum 18:30', autoLimit: 500 });
    expect(request.summary).toBe('Ankara → İzmir otobüsü · Kamil Koç');
  });

  it('tapping again never pays twice: same action, same decision', async () => {
    await bookWatch('watch-bus-izmir', 'en');
    await bookWatch('watch-bus-izmir', 'en');
    expect(readProposals()).toHaveLength(1);
  });

  it('in condition B with a rule that delegates paying under the limit, it is paid without asking', async () => {
    setCondition('B');
    configureExecutor({ condition: 'B', getRule: () => ruleFromAuthority({ taskId: WATCH_TASK_ID, allowedActions: ['pay'], amountCap: 1000 }) });
    const { data } = await bookWatch('watch-bus-izmir', 'en');
    expect(data.kind).toBe('done');
  });

  it('condition A always asks, even inside the rule', async () => {
    setCondition('A');
    configureExecutor({ condition: 'A', getRule: () => ruleFromAuthority({ taskId: WATCH_TASK_ID, allowedActions: ['pay'], amountCap: 1000 }) });
    const { data } = await bookWatch('watch-bus-izmir', 'en');
    expect(data.kind).toBe('approve');
  });

  it('an item that is not watched cannot be booked', async () => {
    await expect(bookWatch('nope', 'en')).rejects.toThrow('This item is not watched any more.');
  });

  it('the alert rules are the ones on 15: turning a rule off there changes the alerts', () => {
    expect(readAlertRules()).toMatchObject({ priceDropOn: true, dropPct: 10, quietOn: true });
    setRuleEnabled('price', false);
    setRuleEnabled('quiet', false);
    expect(readAlertRules()).toMatchObject({ priceDropOn: false, quietOn: false });
  });

  it('items the tracking tool watches during a task (BM-052) are listed after the four of frame 27', async () => {
    const world = sim.reset(1);
    watchlist.watch(findOptions(world, 'hotel').slice(0, 1), world.clock);
    const { items } = readWatches();
    expect(items).toHaveLength(5);
    expect(items[4].name.en).toBe(world.hotels[0].name);
    const { data } = await bookWatch(items[4].id, 'en');
    expect(data.kind).toBe('approve');
  });

  it('"Keep watching" closes the advice for that item only', () => {
    keepWatching('watch-bus-izmir');
    expect(readWatches().adviceClosed).toEqual(['watch-bus-izmir']);
    resetWatchMock();
    expect(readWatches().adviceClosed).toEqual([]);
  });
});
