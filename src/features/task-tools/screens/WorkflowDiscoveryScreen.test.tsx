import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { resetExecutor, resetLog } from '@/execution';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { discoverNow, resetRoutinesMock } from '../data/routines.mock';
import { listWorkflowsNow, resetWorkflowsMock } from '../data/workflows.mock';
import { WorkflowDiscoveryScreen } from './WorkflowDiscoveryScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const props = { onBack: jest.fn(), onAutomated: jest.fn(), onHidden: jest.fn() };

async function renderScreen(lang: 'en' | 'tr' = 'en', routineId?: string) {
  await render(
    <I18nProvider initialLang={lang}>
      <WorkflowDiscoveryScreen routineId={routineId} {...props} />
    </I18nProvider>,
  );
  await act(async () => {});
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

beforeEach(() => {
  setMockDelay(0);
  resetRoutinesMock();
  resetWorkflowsMock([]);
  resetExecutor();
  resetLog();
  Object.values(props).forEach((f) => f.mockClear());
});

describe('47 · Workflow discovery (BM-078)', () => {
  it('shows the routine as in Figma 47: heading, how often, the steps and what automating does', async () => {
    await renderScreen();
    expect(screen.getByText('Routines')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'I spotted a routine' })).toBeTruthy();
    expect(screen.getByText('You did this 6 Fridays in a row.')).toBeTruthy();
    expect(screen.getByText('Friday dinner')).toBeTruthy();
    for (const step of ['Open Yemeksepeti around 19:00', 'Pick Kadıköy Pide or Çiya', 'Spend ₺350 to ₺450', 'Add ayran']) expect(screen.getByText(step)).toBeTruthy();
    expect(screen.getByLabelText(/^Steps of the routine: Open Yemeksepeti around 19:00; Pick/)).toBeTruthy();
    expect(screen.getByText('If you automate it')).toBeTruthy();
    expect(screen.getByText("Every Friday at 18:45 I'll suggest your usual order. You confirm with one tap.")).toBeTruthy();
  });

  it('"Automate it" creates the workflow and goes to 49 with it', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Automate it' }));
    await waitFor(() => expect(props.onAutomated).toHaveBeenCalled());
    expect(props.onAutomated.mock.calls[0][0]).toMatchObject({ id: 'wf-1', on: true, name: { en: 'Friday dinner' } });
    expect(listWorkflowsNow()).toHaveLength(1);
  });

  it('if saving fails, says so and nothing is created', async () => {
    await renderScreen();
    failNextCall('tools');
    await fireEvent.press(screen.getByRole('button', { name: 'Automate it' }));
    expect(await screen.findByText('Could not automate it. Try again.')).toBeTruthy();
    expect(props.onAutomated).not.toHaveBeenCalled();
    expect(listWorkflowsNow()).toHaveLength(0);
  });

  it('"Not now" hides the routine and goes back', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(props.onHidden).toHaveBeenCalled();
    expect(discoverNow()).toEqual({ state: 'none' });
    expect(listWorkflowsNow()).toHaveLength(0);
  });

  it('no routine → the empty state, no buttons', async () => {
    resetRoutinesMock([]);
    await renderScreen();
    expect(screen.getByText("No routine to suggest right now. I'll tell you when I spot one.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Automate it' })).toBeNull();
  });

  it('error → Try again', async () => {
    failNextCall('tools');
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Friday dinner')).toBeTruthy();
  });

  it('back', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('works in Turkish', async () => {
    await renderScreen('tr', 'friday-dinner');
    expect(screen.getByText('Rutinler')).toBeTruthy();
    expect(screen.getByText('Bir rutin fark ettim')).toBeTruthy();
    expect(screen.getByText('Bunu 6 cuma üst üste yaptın.')).toBeTruthy();
    expect(screen.getByText('Cuma akşam yemeği')).toBeTruthy();
    expect(screen.getByText('Ayran ekle')).toBeTruthy();
    expect(screen.getByText('Otomatikleştirirsen')).toBeTruthy();
    expect(screen.getByText("Her cuma saat 18:45'te her zamanki siparişini öneririm. Tek dokunuşla onaylarsın.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Otomatikleştir' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Şimdi değil' })).toBeTruthy();
  });
});
