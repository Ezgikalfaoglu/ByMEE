import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { approveNow, proposeNow, readLog, resetExecutor, resetLog, setLatestTerms } from '@/execution';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { advancePlan, readPlan, resetPlanMock } from '@/features/assistant/data/plan.mock';
import { readAction, registerRequest, resetActionsMock, sampleBookingAction, samplePaymentAction, samplePaymentRequest } from '../data/actions.mock';
import { readRule, resetAuthorityMock, saveRule } from '../data/authority.mock';
import { readLearned, resetLearned } from '../data/learned.mock';
import { resetReplanMock } from '../data/replan.mock';
import { resetResultMock } from '../data/result.mock';
import { NewLimitScreen } from './NewLimitScreen';
import { PlanChangedScreen } from './PlanChangedScreen';
import { TaskCompletedScreen } from './TaskCompletedScreen';

// Every screen reads its texts through useI18n(); tests render in English.
const I18nWrapper = ({ children }: { children: ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>;
const render: typeof rtlRender = (ui, options) => rtlRender(ui, { wrapper: I18nWrapper, ...options });

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetExecutor();
  resetLog();
  resetPlanMock();
  resetActionsMock();
  resetReplanMock();
  resetResultMock();
  resetLearned();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

const rule = (limitPerAction: number) => ({
  id: 'rule-demo', taskId: 'demo', limitPerAction, autoBook: true, shareContact: true, shareRecipients: ['hotel'], payWithSavedCard: true, validFor: 'task' as const, expiresAt: null,
});

/** The plan is paused by a failed re-check, as BM-045 leaves it. */
function pauseByRecheck() {
  proposeNow(sampleBookingAction);
  advancePlan('demo');
  advancePlan('demo');
  setLatestTerms('book-demo', { amount: 9870 });
  try {
    approveNow('book-demo', 'tap');
  } catch {
    // PlanChangedError: nothing ran
  }
  advancePlan('demo');
}

describe('41 · Plan changed (BM-056)', () => {
  async function renderScreen(props: Partial<React.ComponentProps<typeof PlanChangedScreen>> = {}) {
    const h = { onBack: jest.fn(), onAccepted: jest.fn(), onShowOthers: jest.fn() };
    await render(<PlanChangedScreen taskId="demo" {...h} {...props} />);
    await screen.findByTestId('before-now');
    return h;
  }

  it('shows the title, reason, Before (struck, read as "was"), Now with the pill, the impacts and both buttons', async () => {
    await renderScreen();
    for (const text of [
      'Antalya trip', 'The plan changed', 'Your airline cancelled TK 2412.',
      'Before', 'TK 2412 · 08:40 · ₺2.340', 'Now', 'PC 2010 · 10:15 · ₺2.460', '+₺120',
      'What this changes', 'Hotel check-in still fits', '14:00 at Lara Kervan', 'Transfer moved to 11:45', 'No extra cost', 'Price is ₺120 higher', 'Needs your OK',
      'Accept the new plan', 'Show other flights',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getByLabelText('Was TK 2412 · 08:40 · ₺2.340')).toBeTruthy();
  });

  it('a re-check change shows that change; the task stays paused until accept', async () => {
    pauseByRecheck();
    expect(readPlan('demo')?.recheckFailed).toBe(true);
    await renderScreen();
    expect(screen.getByText('+₺1.420')).toBeTruthy();
    expect(advancePlan('demo').status).toBe('changed'); // nothing moves while paused
  });

  it('accept within the limit: the plan runs again and the decision is logged', async () => {
    pauseByRecheck();
    await saveRule(rule(5000), 'Antalya trip');
    const h = await renderScreen();
    await fireEvent.press(screen.getByText('Accept the new plan'));
    await waitFor(() => expect(h.onAccepted).toHaveBeenCalledWith({ next: 'plan' }));
    expect(readPlan('demo')?.recheckFailed).toBe(false);
    expect(readLog().some((e) => e.title.startsWith('New plan accepted') && e.approvedBy === 'you')).toBe(true);
  });

  it('accept over the limit: the extra cost goes to 37', async () => {
    await saveRule(rule(100), 'Antalya trip');
    const h = await renderScreen();
    await fireEvent.press(screen.getByText('Accept the new plan'));
    await waitFor(() => expect(h.onAccepted).toHaveBeenCalledWith({ next: 'payment', actionId: 'replan-demo' }));
    expect(readAction('replan-demo')?.payment?.amount).toBe(2460);
  });

  it('Show other flights and back', async () => {
    const h = await renderScreen();
    await fireEvent.press(screen.getByText('Show other flights'));
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(h.onShowOthers).toHaveBeenCalledTimes(1);
    expect(h.onBack).toHaveBeenCalledTimes(1);
  });

  it('error and offline states', async () => {
    const h = await renderScreen();
    failNextCall('execution', 'down');
    await fireEvent.press(screen.getByText('Accept the new plan'));
    await screen.findByText("That didn't work. Nothing changed.");
    expect(h.onAccepted).not.toHaveBeenCalled();
    await screen.unmount();
    await renderScreen({ offline: true });
    expect(screen.getByText("You're offline.")).toBeTruthy();
    expect(screen.getByText('Accept the new plan')).toBeDisabled();
  });
});

describe('43 · New limit (BM-057)', () => {
  async function renderScreen(props: Partial<React.ComponentProps<typeof NewLimitScreen>> = {}) {
    const h = { onSet: jest.fn(), onKeep: jest.fn() };
    await render(<NewLimitScreen taskId="izmir-bus" {...h} {...props} />);
    await screen.findByTestId('now-value');
    return h;
  }

  it('shows the frame: title, heading, Now → New, slider ends, both switches on, the note and the buttons', async () => {
    await renderScreen();
    for (const text of [
      'Bus to İzmir', 'This needs a higher limit', 'Now', 'New', 'New limit',
      'Only for this task', 'Expires in 24 hours', "The ticket is ₺650. I'll still ask before paying.",
      'Set ₺700', 'Keep ₺500',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getByTestId('now-value')).toHaveTextContent('₺500');
    expect(screen.getByTestId('new-value')).toHaveTextContent('₺700');
    expect(screen.getByLabelText('Only for this task').props.value).toBe(true);
    expect(screen.getByLabelText('Expires in 24 hours').props.value).toBe(true);
    expect(screen.queryByTestId('global-warning')).toBeNull();
  });

  it('from 37: reads the payment, Set raises only this task, the general limit stays, 37 updates', async () => {
    registerRequest(samplePaymentRequest, samplePaymentAction);
    const h = await renderScreen({ actionId: 'pay-demo' });
    await fireEvent.press(screen.getByText('Set ₺700'));
    await waitFor(() => expect(h.onSet).toHaveBeenCalledTimes(1));
    expect(readRule('izmir-bus')?.limitPerAction).toBe(700);
    expect(readRule('izmir-bus')?.expiresAt).not.toBeNull();
    expect(readRule('global')).toBeNull(); // the general limit (50) did not change
    expect(readAction('pay-demo')?.payment?.autoLimit).toBe(700);
    expect(readLog().some((e) => e.title === 'Limit raised to ₺700 for this task')).toBe(true);
  });

  it('turning "Only for this task" off warns and then changes the general rule', async () => {
    const h = await renderScreen();
    await fireEvent(screen.getByLabelText('Only for this task'), 'valueChange', false);
    expect(screen.getByTestId('global-warning')).toHaveTextContent('This changes your limit for all tasks.');
    await fireEvent(screen.getByLabelText('Expires in 24 hours'), 'valueChange', false);
    await fireEvent.press(screen.getByText('Set ₺700'));
    await waitFor(() => expect(h.onSet).toHaveBeenCalledTimes(1));
    expect(readRule('global')?.limitPerAction).toBe(700);
    expect(readRule('global')?.expiresAt).toBeNull();
  });

  it('the suggestion is always above the current limit (a ₺620 ticket under a ₺6.450 limit)', async () => {
    registerRequest({ ...samplePaymentRequest, id: 'pay-low', payment: { ...samplePaymentRequest.payment!, amount: 620, autoLimit: 6450 } }, { ...samplePaymentAction, id: 'pay-low', amount: 620 });
    await renderScreen({ actionId: 'pay-low' });
    expect(screen.getByTestId('new-value')).toHaveTextContent('₺6.500');
    expect(screen.getByText('Set ₺6.500')).toBeEnabled();
  });

  it('from 42: the budget chip amount is the suggestion', async () => {
    await renderScreen({ taskId: 'demo', suggested: 700 });
    expect(screen.getByTestId('new-value')).toHaveTextContent('₺700');
  });

  it('Keep and back change nothing; error and offline states', async () => {
    const h = await renderScreen();
    await fireEvent.press(screen.getByText('Keep ₺500'));
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(h.onKeep).toHaveBeenCalledTimes(2);
    expect(readRule('izmir-bus')).toBeNull();
    failNextCall('execution', 'down');
    await fireEvent.press(screen.getByText('Set ₺700'));
    await screen.findByText("That didn't work. Your limit didn't change.");
    await screen.unmount();
    await renderScreen({ offline: true });
    expect(screen.getByText('Set ₺700')).toBeDisabled();
  });
});

describe('44 · Task completed (BM-058)', () => {
  function completeBooking() {
    proposeNow(sampleBookingAction);
    return approveNow('book-demo', 'tap');
  }
  async function renderScreen() {
    const h = { onNotVerified: jest.fn(), onSeeLog: jest.fn(), onHome: jest.fn(), onReceipt: jest.fn(), onLearned: jest.fn() };
    await render(<TaskCompletedScreen taskId="demo" {...h} />);
    return h;
  }

  it('not verified: the screen is not shown and the route goes back to 22', async () => {
    const h = await renderScreen();
    await waitFor(() => expect(h.onNotVerified).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Done!')).toBeNull();
    expect(readLearned()).toEqual([]);
  });

  it('verified: Done!, summary with time saved, receipt, I learned; fact saved and completion logged once', async () => {
    completeBooking();
    const h = await renderScreen();
    await screen.findByText('Done!');
    for (const text of [
      'Your Antalya trip is booked. I saved you 2 h 40 min of work.',
      'Booking', 'Confirmed', 'Lara Kervan Otel', 'Jun 12–15 · 3 nights · 2 adults',
      'Paid', '₺8.450', 'Saved by price tracking', '₺1.150', 'Flight', 'TK 2412 · ₺2.340',
      'I learned', "Being near the sea matters more to you than price. I'll use that next time.",
      'See the log', 'Home',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(h.onNotVerified).not.toHaveBeenCalled();
    expect(readLearned()).toEqual([expect.objectContaining({ source: 'Task Antalya trip' })]);
    await screen.unmount();
    await renderScreen();
    await screen.findByText('Done!');
    expect(readLearned()).toHaveLength(1);
    expect(readLog().filter((e) => e.title === 'Task completed · Antalya trip')).toHaveLength(1);
  });

  it('See the log (with the task), Home, receipt → 46, I learned → 12', async () => {
    completeBooking();
    const h = await renderScreen();
    await screen.findByText('Done!');
    await fireEvent.press(screen.getByText('See the log'));
    await fireEvent.press(screen.getByText('Home'));
    await fireEvent.press(screen.getByTestId('receipt'));
    await fireEvent.press(screen.getByTestId('learned'));
    expect(h.onSeeLog).toHaveBeenCalledWith('demo');
    expect(h.onHome).toHaveBeenCalledTimes(1);
    expect(h.onReceipt).toHaveBeenCalledWith(readLog().find((e) => e.actionId === 'book-demo' && e.status === 'approved')?.id);
    expect(h.onLearned).toHaveBeenCalledTimes(1);
  });

  it('loading error shows the retry state', async () => {
    failNextCall('tasks', 'No connection');
    await renderScreen();
    await screen.findByText('No connection');
  });
});
