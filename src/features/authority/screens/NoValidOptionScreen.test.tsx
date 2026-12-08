import { fireEvent, render as rtlRender, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { readLog, resetExecutor, resetLog } from '@/execution';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { failOptions, readPlan, resetPlanMock } from '@/features/assistant/data/plan.mock';
import { resetAuthorityMock, saveRule } from '../data/authority.mock';
import { readAppliedChanges, resetBlockersMock } from '../data/blockers.mock';
import { NoValidOptionScreen } from './NoValidOptionScreen';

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
  resetBlockersMock();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

async function renderScreen(props: Partial<React.ComponentProps<typeof NoValidOptionScreen>> = {}) {
  const h = { onBack: jest.fn(), onTried: jest.fn(), onStopped: jest.fn(), onNeedsLimit: jest.fn() };
  await render(<NoValidOptionScreen taskId="demo" {...h} {...props} />);
  await screen.findByTestId('blockers');
  return h;
}

describe('42 · No valid option (BM-048)', () => {
  it('shows the task title, heading, what blocked it, the fine constraint, the chips and both buttons', async () => {
    await renderScreen();
    for (const text of [
      'Dinner in Kadıköy',
      "I couldn't find a match",
      'What blocked it',
      'Saturday 20:00, 4 people', 'All 12 places are full',
      'Under ₺600 per person', 'Only 2 places, both full',
      'Kadıköy', 'Fine',
      'Should I try with…',
      'Saturday 21:30', 'Moda instead', 'Up to ₺700',
      'Try with these changes', 'Stop this task',
    ]) {
      expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    }
  });

  it('"Try with these changes" is disabled until a chip is picked; nothing changes by itself', async () => {
    await renderScreen();
    expect(screen.getByText('Try with these changes')).toBeDisabled();
    expect(readAppliedChanges('demo')).toEqual([]);
    await fireEvent.press(screen.getByTestId('chip-c1'));
    expect(screen.getByText('Try with these changes')).toBeEnabled();
    expect(screen.getByTestId('chip-c1').props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByTestId('chip-c1'));
    expect(screen.getByText('Try with these changes')).toBeDisabled();
  });

  it('trying with picked chips relaxes only those constraints, logs it and runs the plan again', async () => {
    failOptions('demo');
    const h = await renderScreen();
    await fireEvent.press(screen.getByTestId('chip-c1'));
    await fireEvent.press(screen.getByTestId('chip-c2'));
    await fireEvent.press(screen.getByText('Try with these changes'));
    await waitFor(() => expect(h.onTried).toHaveBeenCalledTimes(1));
    expect(h.onTried.mock.calls[0][0].map((s: { id: string }) => s.id)).toEqual(['c1', 'c2']);
    expect(readAppliedChanges('demo').map((s) => s.label)).toEqual(['Saturday 21:30', 'Moda instead']);
    const plan = readPlan('demo');
    expect(plan?.status).toBe('running');
    expect(plan?.noValidOption).toBeFalsy();
    const entry = readLog().find((e) => e.title.startsWith('Trying again with'));
    expect(entry?.title).toBe('Trying again with Saturday 21:30, Moda instead');
    expect(entry?.approvedBy).toBe('you');
  });

  it('a budget chip above the limit goes through 43 instead of changing anything', async () => {
    await saveRule(
      { id: 'rule-demo', taskId: 'demo', limitPerAction: 600, autoBook: true, shareContact: false, shareRecipients: [], payWithSavedCard: false, validFor: 'task', expiresAt: null },
      'Dinner in Kadıköy',
    );
    const h = await renderScreen();
    await fireEvent.press(screen.getByTestId('chip-c3'));
    await fireEvent.press(screen.getByText('Try with these changes'));
    expect(h.onNeedsLimit).toHaveBeenCalledTimes(1);
    expect(h.onNeedsLimit.mock.calls[0][0].amount).toBe(700);
    expect(h.onTried).not.toHaveBeenCalled();
    expect(readAppliedChanges('demo')).toEqual([]);
  });

  it('a budget chip under the limit (default ₺5.000) is applied like the others', async () => {
    const h = await renderScreen();
    await fireEvent.press(screen.getByTestId('chip-c3'));
    await fireEvent.press(screen.getByText('Try with these changes'));
    await waitFor(() => expect(h.onTried).toHaveBeenCalledTimes(1));
    expect(h.onNeedsLimit).not.toHaveBeenCalled();
  });

  it('"Stop this task" ends the task and goes to My tasks', async () => {
    failOptions('demo');
    const h = await renderScreen();
    await fireEvent.press(screen.getByText('Stop this task'));
    await waitFor(() => expect(h.onStopped).toHaveBeenCalledTimes(1));
    expect(readPlan('demo')?.status).toBe('stopped');
    expect(readLog().some((e) => e.title === 'Task stopped · no valid option')).toBe(true);
  });

  it('the back arrow goes back to 22', async () => {
    const h = await renderScreen();
    await fireEvent.press(screen.getByLabelText('Back'));
    expect(h.onBack).toHaveBeenCalledTimes(1);
  });

  it('error state: a failed try shows "That didn\'t work. Nothing changed."', async () => {
    const h = await renderScreen();
    await fireEvent.press(screen.getByTestId('chip-c1'));
    failNextCall('tasks', 'Tool did not answer');
    await fireEvent.press(screen.getByText('Try with these changes'));
    await screen.findByText("That didn't work. Nothing changed.");
    expect(h.onTried).not.toHaveBeenCalled();
  });

  it('offline: both buttons disabled with "You\'re offline."; loading error has a retry', async () => {
    await renderScreen({ offline: true });
    expect(screen.getByText("You're offline.")).toBeTruthy();
    expect(screen.getByText('Try with these changes')).toBeDisabled();
    expect(screen.getByText('Stop this task')).toBeDisabled();
    await screen.unmount();

    failNextCall('tasks', 'No connection');
    await render(<NoValidOptionScreen taskId="demo" onBack={jest.fn()} onTried={jest.fn()} onStopped={jest.fn()} onNeedsLimit={jest.fn()} />);
    await screen.findByText('No connection');
    await fireEvent.press(screen.getByText('Try again'));
    await screen.findByTestId('blockers');
  });
});
