import { act, fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { proposeNow, readLog, readProposal, resetExecutor, resetLog } from '@/execution';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { advancePlan, readPlan, resetPlanMock } from '@/features/assistant/data/plan.mock';
import { sampleBookingAction } from '../data/actions.mock';
import { resetAuthorityMock } from '../data/authority.mock';
import { readStopState, resetStopMock } from '../data/stop.mock';
import { EmergencyStopScreen } from './EmergencyStopScreen';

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
  resetStopMock();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

/** The hold is 2 s in the app; tests use 40 ms. */
const HOLD = 40;

async function renderScreen(props: Partial<React.ComponentProps<typeof EmergencyStopScreen>> = {}) {
  const onCancel = jest.fn();
  const onDone = jest.fn();
  const onResumed = jest.fn();
  await render(<EmergencyStopScreen taskId="demo" holdMs={HOLD} onCancel={onCancel} onDone={onDone} onResumed={onResumed} {...props} />);
  await screen.findByTestId('will-stop');
  return { onCancel, onDone, onResumed };
}

async function hold(ms: number) {
  const button = screen.getByTestId('hold-to-stop');
  await fireEvent(button, 'pressIn');
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
  await fireEvent(button, 'pressOut');
}

describe('40 · Emergency stop (BM-047)', () => {
  it('shows the title, question, explanation, hold hint and the tasks that will stop', async () => {
    await renderScreen();
    for (const text of [
      'Emergency stop',
      'Stop everything?',
      "I'll pause all tasks right away and undo what I can.",
      'Hold for 2 seconds',
      'This will stop',
      'Antalya trip', 'Booking', 'Running',
      'Bus to İzmir', 'Payment', 'Waiting',
      'Price watch', '4 items',
      'Cancel',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
    expect(screen.getByTestId('hold-to-stop')).toBeTruthy();
  });

  it('letting go before the hold ends stops nothing', async () => {
    await renderScreen();
    await hold(5);
    await act(async () => {
      await new Promise((r) => setTimeout(r, HOLD + 20));
    });
    expect(screen.getByText('Stop everything?')).toBeTruthy();
    expect(readStopState().stoppedAt).toBeNull();
    expect(readPlan('demo')).toBeNull();
  });

  it('holding for the full time pauses every task, cancels pending actions and writes one log entry', async () => {
    advancePlan('demo'); // the live plan exists and runs
    proposeNow(sampleBookingAction); // a pending approval (36)
    await renderScreen();
    await hold(HOLD + 60);

    await screen.findByText('Everything is paused.');
    expect(readPlan('demo')?.status).toBe('paused');
    expect(readProposal('book-demo')?.status).toBe('cancelled');
    const entries = readLog().filter((e) => e.title === 'Emergency stop');
    expect(entries).toHaveLength(1);
    expect(entries[0].result).toContain('Antalya trip');
    expect(entries[0].result).toContain('cancelled 1 pending action');
    expect(screen.getAllByText('Paused')).toHaveLength(3);
    expect(screen.getByText('Resume all')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
  });

  it('Done goes to Home with the result; Resume all runs the tasks again', async () => {
    advancePlan('demo');
    const h = await renderScreen();
    await hold(HOLD + 60);
    await screen.findByText('Everything is paused.');

    await fireEvent.press(screen.getByText('Resume all'));
    await waitFor(() => expect(h.onResumed).toHaveBeenCalledTimes(1));
    expect(readPlan('demo')?.status).toBe('waiting'); // the sample plan still has a step waiting for approval

    await fireEvent.press(screen.getByText('Done'));
    expect(h.onDone).toHaveBeenCalledTimes(1);
    expect(h.onDone.mock.calls[0][0].stopped).toHaveLength(3);
  });

  it('screen reader: the activate action stops without holding', async () => {
    await renderScreen();
    await fireEvent(screen.getByTestId('hold-to-stop'), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    await screen.findByText('Everything is paused.');
    expect(readStopState().stoppedAt).not.toBeNull();
  });

  it('Cancel and the back arrow return without stopping anything', async () => {
    const h = await renderScreen();
    await fireEvent.press(screen.getByText('Cancel'));
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(h.onCancel).toHaveBeenCalledTimes(2);
    expect(readStopState().stoppedAt).toBeNull();
  });

  it('when the stop fails the list stays and the hint says "Some tasks didn\'t stop. Try again."', async () => {
    await renderScreen();
    failNextCall('execution', 'Tool did not answer');
    await hold(HOLD + 60);
    await screen.findByText("Some tasks didn't stop. Try again.");
    expect(screen.getByText('Antalya trip')).toBeTruthy();
    expect(screen.getByText('Stop everything?')).toBeTruthy();
    expect(readStopState().stoppedAt).toBeNull();

    await hold(HOLD + 60);
    await screen.findByText('Everything is paused.');
  });

  it('offline: the button is disabled and the hint says "You\'re offline."', async () => {
    await renderScreen({ offline: true });
    expect(screen.getByText("You're offline.")).toBeTruthy();
    expect(screen.getByTestId('hold-to-stop')).toBeDisabled();
  });

  it('loading error shows the retry state', async () => {
    failNextCall('tasks', 'No connection');
    await render(<EmergencyStopScreen taskId="demo" holdMs={HOLD} onCancel={jest.fn()} onDone={jest.fn()} />);
    await screen.findByText('No connection');
    await fireEvent.press(screen.getByText('Try again'));
    await screen.findByTestId('will-stop');
  });
});
