import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ToastProvider } from '@/components';
import { readLog, resetLog } from '@/execution';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { createMemoryBackend, setStorageBackend } from '@/storage/settings';
import { readGlobal, resetPermissionsMock } from '../data/permissions.mock';
import { PermissionsAndApprovalRulesScreen } from './PermissionsAndApprovalRulesScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const props = { onBack: jest.fn(), onHistory: jest.fn() };

async function renderScreen(lang: 'en' | 'tr' = 'en') {
  await render(
    <I18nProvider initialLang={lang}>
      <ToastProvider>
        <PermissionsAndApprovalRulesScreen {...props} />
      </ToastProvider>
    </I18nProvider>,
  );
  await act(async () => {});
  // The loading text ends with "…" in both languages.
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

const checked = (name: string) => screen.getByRole('radio', { name }).props.accessibilityState.checked;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const flat = (el: { props: Record<string, any> }) => [el.props.style].flat(3).reduce((a: object, s) => ({ ...a, ...(s as object) }), {}) as Record<string, unknown>;

beforeEach(() => {
  setMockDelay(0);
  setStorageBackend(createMemoryBackend());
  resetPermissionsMock();
  resetLog();
  Object.values(props).forEach((f) => f.mockClear());
});

describe('50 · Permissions and approval rules (BM-072)', () => {
  it('shows frame 50: title, the two limit cards and the five rows with Ask / Auto / Never (defaults: Delete Never, the rest Auto)', async () => {
    await renderScreen();
    expect(screen.getByText('You stay in control')).toBeTruthy();
    expect(screen.getByText('Set what I can do on my own.')).toBeTruthy();
    expect(screen.getByText('Always ask over')).toBeTruthy();
    expect(screen.getByText('₺5.000')).toBeTruthy();
    expect(screen.getByText('Auto approve up to')).toBeTruthy();
    expect(screen.getByText('₺200')).toBeTruthy();
    for (const row of ['Payments', 'Send emails', 'Calendar', 'Share personal data', 'Delete things']) {
      expect(screen.getByText(row)).toBeTruthy();
      for (const mode of ['Ask', 'Auto', 'Never']) expect(screen.getByRole('radio', { name: `${row}: ${mode}` })).toBeTruthy();
    }
    expect(checked('Payments: Auto')).toBe(true);
    expect(checked('Send emails: Auto')).toBe(true);
    expect(checked('Calendar: Auto')).toBe(true);
    expect(checked('Share personal data: Auto')).toBe(true);
    expect(checked('Delete things: Never')).toBe(true);
    expect(screen.getByRole('button', { name: 'Permission history' })).toBeTruthy();
  });

  it('Never is red', async () => {
    await renderScreen();
    expect(flat(screen.getByRole('radio', { name: 'Delete things: Never' })).backgroundColor).toBe('#D23C68');
    expect(flat(screen.getByRole('radio', { name: 'Payments: Auto' })).backgroundColor).toBe('#2A2470');
  });

  it('a change is saved, logged and confirmed with "Saved."', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'Send emails: Ask' }));
    expect(await screen.findByText('Saved.')).toBeTruthy();
    expect(checked('Send emails: Ask')).toBe(true);
    expect(readGlobal().byType.emails).toBe('ask');
    expect(readLog().map((e) => e.title)).toEqual(['Permission changed · Send emails: Auto → Ask']);
  });

  it('payments on Ask say that small payments still run on their own', async () => {
    await renderScreen();
    expect(screen.queryByText('Up to ₺200 I pay on my own. Above that I ask.')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Payments: Ask' }));
    expect(await screen.findByText('Up to ₺200 I pay on my own. Above that I ask.')).toBeTruthy();
  });

  it('limits: tap a card, enter an amount; auto at or over the ask limit shows the error and saves nothing', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Auto approve up to: ₺200. Tap to change.' }));
    await fireEvent.changeText(screen.getByLabelText('Amount in ₺'), '6000');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Auto limit must be lower than the ask limit.')).toBeTruthy();
    expect(readGlobal().autoUpTo).toBe(200);
    expect(readLog()).toEqual([]);

    await fireEvent.press(screen.getByRole('button', { name: 'Auto approve up to: ₺200. Tap to change.' }));
    await fireEvent.changeText(screen.getByLabelText('Amount in ₺'), '500');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('₺500')).toBeTruthy();
    expect(screen.queryByText('Auto limit must be lower than the ask limit.')).toBeNull();
    expect(readGlobal().autoUpTo).toBe(500);
  });

  it('"Permission history" opens the activity log', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Permission history' }));
    expect(props.onHistory).toHaveBeenCalled();
  });

  it('a failed save changes nothing and says so', async () => {
    await renderScreen();
    failNextCall('execution');
    await fireEvent.press(screen.getByRole('radio', { name: 'Calendar: Ask' }));
    expect(await screen.findByText("That didn't work. Nothing was changed.")).toBeTruthy();
    expect(checked('Calendar: Auto')).toBe(true);
  });

  it('shows an error with Try again', async () => {
    failNextCall('execution');
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('You stay in control')).toBeTruthy();
    expect(screen.getByText('₺5.000')).toBeTruthy();
  });

  it('back', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('Kontrol sende')).toBeTruthy();
    expect(screen.getByText('Üstünde hep sor')).toBeTruthy();
    expect(checked('Bir şeyleri silme: Asla')).toBe(true);
    expect(screen.getByRole('button', { name: 'İzin geçmişi' })).toBeTruthy();
  });
});
