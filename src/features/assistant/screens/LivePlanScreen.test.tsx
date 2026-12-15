import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { approveNow, cancelNow, proposeNow, resetExecutor } from '@/execution/executor';
import { sampleBookingAction } from '../../authority/data/actions.mock';
import { advancePlan, completePlan, failOptions, failRecheck, readPlan, resetPlanMock } from '../data/plan.mock';
import { LivePlanScreen } from './LivePlanScreen';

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
  resetPlanMock();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

function handlers() {
  return {
    onBack: jest.fn(), onAgents: jest.fn(), onApprove: jest.fn(), onLogEntry: jest.fn(), onChangePlan: jest.fn(),
    onStop: jest.fn(), onCompleted: jest.fn(), onPlanChanged: jest.fn(), onNoValidOption: jest.fn(), onNeedsApproval: jest.fn(),
  };
}

async function renderScreen(props: Partial<React.ComponentProps<typeof LivePlanScreen>> = {}) {
  const h = handlers();
  await render(<LivePlanScreen taskId="demo" pollIntervalMs={100000} {...h} {...props} />);
  await screen.findByTestId('timeline');
  return h;
}

describe('22 · Live plan (BM-034)', () => {
  it('shows the counter, time left, step bar, Now card, timeline and buttons', async () => {
    await renderScreen();
    for (const text of [
      'Antalya trip', 'Live', '3', '/5', 'steps done · about 4 min left',
      'Now', 'Price agent', 'Comparing the latest prices of 3 hotels', 'Kervan', '₺8.450', 'Sealife', '₺9.120', 'Rixos', '…',
      'Plan',
      'Understood dates and budget', 'Calendar agent · 09:12',
      'Found a flight · ₺2.340', 'Flight agent · 09:14',
      'Comparing hotels', 'Price agent · now',
      'Ask you to approve the hotel', 'Over your ₺5.000 limit', 'Approval',
      'Complete the booking',
      'Change the plan',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByLabelText('3 of 5 steps done, about 4 minutes left')).toBeTruthy();
    expect(screen.getAllByTestId('bar-done')).toHaveLength(3);
    expect(screen.getAllByTestId('bar-current')).toHaveLength(1);
    expect(screen.getAllByTestId('bar-rest')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Stop' })).toBeTruthy();
  });

  it('a step waiting for approval shows the amber badge and tapping it opens 36', async () => {
    const h = await renderScreen();
    expect(h.onNeedsApproval).toHaveBeenCalledWith(expect.objectContaining({ id: 's4' }));
    await fireEvent.press(screen.getByTestId('step-s4'));
    expect(h.onApprove).toHaveBeenCalledWith('book-demo', expect.objectContaining({ title: 'Ask you to approve the hotel' }));
  });

  it('a done step opens its log entry; the Now card opens 23; the buttons go where the story says', async () => {
    const h = await renderScreen();
    await fireEvent.press(screen.getByTestId('step-s1'));
    expect(h.onLogEntry).toHaveBeenCalledWith('sample-plan-1', expect.objectContaining({ id: 's1' }));
    await fireEvent.press(screen.getByTestId('now-card'));
    expect(h.onAgents).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Change the plan' }));
    expect(h.onChangePlan).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByTestId('stop'));
    expect(h.onStop).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(h.onBack).toHaveBeenCalledTimes(1);
  });

  it('nothing stops until 40 is confirmed: the stop only navigates', async () => {
    const h = await renderScreen();
    await fireEvent.press(screen.getByTestId('stop'));
    expect(h.onStop).toHaveBeenCalled();
    expect(screen.getByText('Live')).toBeTruthy();
    expect(screen.getByText('Comparing hotels')).toBeTruthy();
  });

  it('live updates: prices, counter, bar and timeline change without reload', async () => {
    await renderScreen({ pollIntervalMs: 30 });
    expect(screen.getByText('…')).toBeTruthy();

    advancePlan('demo');
    await screen.findByText('₺9.870');

    advancePlan('demo');
    await screen.findByText('Price agent · 09:18');
    expect(screen.queryByTestId('now-card')).toBeNull();
    expect(screen.getByLabelText(/3 of 5 steps done, about 2 minutes left/)).toBeTruthy();
    expect(screen.getAllByTestId('bar-done')).toHaveLength(3);
  });

  it('when every step is done the screen replaces itself with 44', async () => {
    const h = await renderScreen({ pollIntervalMs: 30 });
    completePlan('demo');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });
    expect(h.onCompleted).toHaveBeenCalledTimes(1);
  });

  it('a failed re-check opens 41', async () => {
    const h = await renderScreen({ pollIntervalMs: 30 });
    failRecheck('demo');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });
    expect(h.onPlanChanged).toHaveBeenCalledTimes(1);
  });

  it('honest results: every step done but the record not verified → "Checking the booking…", no 44', async () => {
    const verified = { value: false };
    const h = await renderScreen({ pollIntervalMs: 30, isVerified: () => verified.value });
    completePlan('demo');
    await screen.findByText('Checking the booking…');
    expect(h.onCompleted).not.toHaveBeenCalled();
    verified.value = true;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });
    expect(h.onCompleted).toHaveBeenCalledTimes(1);
  });

  it('nothing fits the constraints → 42 No valid option (BM-048)', async () => {
    const h = await renderScreen({ pollIntervalMs: 30 });
    failOptions('demo');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });
    expect(h.onNoValidOption).toHaveBeenCalledTimes(1);
    expect(h.onPlanChanged).not.toHaveBeenCalled();
  });

  it('a failed poll keeps the last state and shows "Reconnecting…"', async () => {
    await renderScreen({ pollIntervalMs: 200 }); // long enough for the pill to be seen before the next poll
    failNextCall('tasks');
    await screen.findByText('Reconnecting…');
    expect(screen.getByText('Comparing hotels')).toBeTruthy();
    await screen.findByText('Live');
  });

  it('offline: "Offline" pill and no actions', async () => {
    const h = await renderScreen({ offline: true });
    expect(screen.getByText('Offline')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('step-s4'));
    await fireEvent.press(screen.getByTestId('stop'));
    expect(h.onApprove).not.toHaveBeenCalled();
    expect(h.onStop).not.toHaveBeenCalled();
  });

  it('shows the loading state, then the error state with retry', async () => {
    setMockDelay(30);
    failNextCall('tasks');
    await render(<LivePlanScreen taskId="demo" pollIntervalMs={100000} {...handlers()} />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    await screen.findByText('Bir şeyler ters gitti.');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByTestId('timeline');
  });
});

describe('22 · Live plan follows the approval on 36 (BM-034)', () => {
  it('after the waiting step is approved the plan goes on and finishes; cancelling blocks it', async () => {
    resetExecutor();
    proposeNow(sampleBookingAction);
    advancePlan('demo'); // prices
    advancePlan('demo'); // hotels compared
    advancePlan('demo'); // waiting: nothing approved yet → unchanged
    expect(readPlanSteps().map((s) => s.status)).toEqual(['done', 'done', 'done', 'waiting', 'next']);

    approveNow('book-demo', 'tap');
    advancePlan('demo');
    expect(readPlanSteps().map((s) => s.status)).toEqual(['done', 'done', 'done', 'done', 'running']);
    advancePlan('demo');
    expect(readPlanSteps().every((s) => s.status === 'done')).toBe(true);

    resetPlanMock();
    resetExecutor();
    proposeNow(sampleBookingAction);
    cancelNow('book-demo');
    advancePlan('demo');
    advancePlan('demo');
    advancePlan('demo');
    expect(readPlanSteps()[3]).toMatchObject({ status: 'blocked', detail: 'You cancelled this.' });
  });
});

function readPlanSteps() {
  return readPlan('demo')!.steps;
}
