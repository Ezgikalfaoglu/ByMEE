import { configureExecutor, decide, readProposal, readProposals, resetExecutor } from '@/execution';
import { resetCondition, ruleFromAuthority } from '@/execution/policy';
import { getAction } from '@/features/authority/data/actions.mock';
import { setMockDelay } from '@/services';
import { tools } from '@/tools/registry';
import { acceptOffer, negotiationTask, readNegotiation, resetOffersMock, stopNegotiation } from './offers.mock';

const now = new Date('2026-12-16T12:00:00+03:00');
const taskRule = () => ruleFromAuthority({ taskId: 'demo', allowedActions: ['search', 'compare', 'offer'], amountCap: 4000 });

beforeEach(() => {
  setMockDelay(0);
  resetExecutor();
  resetCondition();
  resetOffersMock();
  configureExecutor({ now: () => now, getRule: () => null, condition: 'B' });
});

describe('28 · Offers and negotiation data (BM-067)', () => {
  it('"I won\'t go above ₺4.000 without asking you": in B an offer up to the limit runs, above it asks', () => {
    const offer = (amount: number) =>
      tools.action.offer!.propose(`offer-${amount}`, { title: 'Offer', amount, recipient: 'TeknoBazaar' }, { task: negotiationTask('en'), lang: 'en' });
    expect(decide(offer(3900), taskRule(), now).result).toBe('allowed');
    expect(decide(offer(4000), taskRule(), now).result).toBe('allowed');
    expect(decide(offer(4050), taskRule(), now)).toMatchObject({ result: 'needs_approval', reason: 'Over the limit' });
  });

  it('condition A asks before every offer, even under the limit', () => {
    configureExecutor({ condition: 'A' });
    const offer = tools.action.offer!.propose('o', { title: 'Offer', amount: 3700, recipient: 'TeknoBazaar' }, { task: negotiationTask('en'), lang: 'en' });
    expect(decide(offer, taskRule(), now).result).toBe('needs_approval');
  });

  it('"Accept ₺3.950" proposes the payment to Ayşe K.; with no rule saved on 35 it asks on 37', async () => {
    const { data } = await acceptOffer('demo', 'seller-ayse', 'en');
    expect(data).toEqual({ kind: 'approve', actionId: 'pay-offer-demo-seller-ayse', screen: 'approve-payment' });
    expect(readProposals()[0].action).toMatchObject({ type: 'pay', amount: 3950, recipient: 'Ayşe K.' });
    const { data: request } = await getAction(data.actionId, 'tr');
    expect(request.summary).toBe('İkinci el iPad Air · Ayşe K.');
    expect(request.payment?.amount).toBe(3950);
  });

  it('a task rule that allows offers but not the saved card blocks the payment (the executor decides, not the screen)', async () => {
    configureExecutor({ getRule: () => taskRule() });
    const { data } = await acceptOffer('demo', 'seller-ayse', 'en');
    expect(data).toEqual({ kind: 'blocked', actionId: 'pay-offer-demo-seller-ayse', reason: 'The saved card may not be used' });
  });

  it('pressing Accept again never pays twice', async () => {
    await acceptOffer('demo', 'seller-ayse', 'en');
    await acceptOffer('demo', 'seller-ayse', 'en');
    expect(readProposals()).toHaveLength(1);
  });

  it('only the best offer can be accepted', async () => {
    await expect(acceptOffer('demo', 'seller-teknobazaar', 'en')).rejects.toThrow('This offer is not available any more.');
  });

  it('Stop: waiting sellers stop, nothing more can be accepted, and a payment waiting on 37 is cancelled', async () => {
    const { data } = await acceptOffer('demo', 'seller-ayse', 'en');
    expect(readProposal(data.actionId)?.status).toBe('waiting');
    const { data: talk } = await stopNegotiation('demo');
    expect(talk.stopped).toBe(true);
    expect(talk.sellers.map((s) => s.status)).toEqual(['stopped', 'accepted']);
    expect(readProposal(data.actionId)?.status).toBe('cancelled');
    expect(readNegotiation('demo').stopped).toBe(true);
    await expect(acceptOffer('demo', 'seller-ayse', 'tr')).rejects.toThrow('Bu pazarlığı durdurdun.');
  });

  it('every task has its own talk', async () => {
    await stopNegotiation('a');
    expect(readNegotiation('a').stopped).toBe(true);
    expect(readNegotiation('b').stopped).toBe(false);
  });
});
