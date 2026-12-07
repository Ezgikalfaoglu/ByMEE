import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { readLog, resetExecutor } from '@/execution';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { readAction, readApprovals, resetActionsMock } from '../data/actions.mock';
import { resetAuthorityMock } from '../data/authority.mock';
import { DataSharingApprovalScreen } from './DataSharingApprovalScreen';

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
  resetActionsMock();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

async function renderScreen(props: Partial<React.ComponentProps<typeof DataSharingApprovalScreen>> = {}) {
  const onShared = jest.fn();
  const onCancelled = jest.fn();
  await render(<DataSharingApprovalScreen actionId="share-demo" onShared={onShared} onCancelled={onCancelled} {...props} />);
  await screen.findByTestId('share-list');
  return { onShared, onCancelled };
}

const checkbox = (id: string) => screen.getByTestId(`item-${id}`);
const checked = (id: string) => checkbox(id).props.accessibilityState.checked as boolean;

describe('38 · Data sharing approval (BM-038)', () => {
  it('shows the heading, the checklist with reasons, the note and the buttons', async () => {
    await renderScreen();
    for (const text of [
      'Share data', 'Share these with Acme HR?',
      'Full name', 'Email', 'Phone number', 'Not needed for this form', 'CV_Elif_EN.pdf', 'Home address', 'Never shared without asking',
      'They get only what you tick. I log every share.',
      'Share 3 items', 'Cancel',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getAllByRole('checkbox')).toHaveLength(5);
  });

  it('items the form does not need are unticked; home address is never pre-ticked', async () => {
    await renderScreen();
    expect(checked('name')).toBe(true);
    expect(checked('email')).toBe(true);
    expect(checked('phone')).toBe(false);
    expect(checked('cv')).toBe(true);
    expect(checked('address')).toBe(false);
  });

  it('the button text follows the ticked count and 0 ticked disables it', async () => {
    await renderScreen();
    await fireEvent.press(checkbox('email'));
    expect(screen.getByText('Share 2 items')).toBeTruthy();
    await fireEvent.press(checkbox('name'));
    await fireEvent.press(checkbox('cv'));
    const button = screen.getByRole('button', { name: 'Share 0 items' });
    expect(button.props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(checkbox('phone'));
    expect(screen.getByRole('button', { name: 'Share 1 items' }).props.accessibilityState.disabled).toBe(false);
  });

  it('unticking Phone and sharing logs exactly name, email and CV', async () => {
    const { onShared } = await renderScreen();
    expect(checked('phone')).toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Share 3 items' }));
    await act(async () => {});

    expect(onShared).toHaveBeenCalledTimes(1);
    const [approval, items] = onShared.mock.calls[0];
    expect(approval.transactionId).toMatch(/^tx-/);
    expect(items).toEqual(['Full name', 'Email', 'CV_Elif_EN.pdf']);
    expect(readLog().at(-1)).toMatchObject({ status: 'approved', dataShared: ['Full name', 'Email', 'CV_Elif_EN.pdf'] });
    expect(readAction('share-demo')?.status).toBe('done');
  });

  it('ticking Home address shares it too, and the record lists it', async () => {
    const { onShared } = await renderScreen();
    await fireEvent.press(checkbox('address'));
    await fireEvent.press(screen.getByRole('button', { name: 'Share 4 items' }));
    await act(async () => {});
    expect(onShared.mock.calls[0][1]).toContain('Home address');
    expect(readLog().at(-1)?.dataShared).toContain('Home address');
  });

  it('Cancel and Back cancel the action: nothing is shared', async () => {
    const { onCancelled } = await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => {});
    expect(onCancelled).toHaveBeenCalledWith(expect.objectContaining({ status: 'blocked' }));
    expect(readApprovals().at(-1)?.decision).toBe('cancelled');
    expect(readLog().at(-1)?.dataShared).toEqual([]);

    await screen.unmount();
    const again = await renderScreen({ actionId: 'share-2' });
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await act(async () => {});
    expect(again.onCancelled).toHaveBeenCalledTimes(1);
  });

  it('a failed share shows the standard message and shares nothing', async () => {
    const { onShared } = await renderScreen();
    failNextCall('execution', "That didn't work. Nothing was shared.");
    await fireEvent.press(screen.getByRole('button', { name: 'Share 3 items' }));
    await screen.findByText("That didn't work. Nothing was shared.");
    expect(onShared).not.toHaveBeenCalled();
    expect(readAction('share-demo')?.status).toBe('proposed');
  });

  it('offline: checkboxes and Share are disabled with "You\'re offline."', async () => {
    await renderScreen({ offline: true });
    expect(screen.getByText("You're offline.")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Share 3 items' }).props.accessibilityState.disabled).toBe(true);
    expect(checkbox('email').props.accessibilityState.disabled).toBe(true);
  });

  it('shows the loading state, then the error state with retry', async () => {
    setMockDelay(30);
    failNextCall('execution');
    await render(<DataSharingApprovalScreen actionId="share-demo" onShared={jest.fn()} onCancelled={jest.fn()} />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    await screen.findByText('Bir şeyler ters gitti.');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByTestId('share-list');
  });
});
