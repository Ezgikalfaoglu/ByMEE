import 'react-native-gesture-handler/jestSetup';
import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { resetExecutor } from '@/execution';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { readAction, readApprovals, registerRequest, resetActionsMock, samplePaymentAction, samplePaymentRequest } from '../data/actions.mock';
import { readAuthorityLog, resetAuthorityMock } from '../data/authority.mock';
import { PaymentApprovalScreen } from './PaymentApprovalScreen';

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

async function renderScreen(props: Partial<React.ComponentProps<typeof PaymentApprovalScreen>> = {}) {
  const onPaid = jest.fn();
  const onCancelled = jest.fn();
  await render(<PaymentApprovalScreen actionId="pay-demo" onPaid={onPaid} onCancelled={onCancelled} {...props} />);
  await screen.findByText('₺650');
  return { onPaid, onCancelled };
}

const knob = () => screen.getByTestId('slide-knob');

describe('37 · Payment approval (BM-030)', () => {
  it('shows the amount, what it is for, the reason pill, the details card and the controls', async () => {
    await renderScreen();
    for (const text of [
      'Payment', '₺650', 'Bus to İzmir · Kamil Koç', 'Over your ₺500 auto limit',
      'Card', '•••• 4821', 'Seat', '14 · window', 'Leaves', 'Fri 18:30', 'Refund', 'Until 2 h before',
      'Slide to pay ₺650', 'Cancel',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.queryByText(/4821 \d|\d{8,}/)).toBeNull();
  });

  it('nothing is paid before a full slide; a full slide pays once and logs amount and transaction id', async () => {
    const { onPaid } = await renderScreen();
    expect(readApprovals()).toEqual([]);

    // Accessible alternative to the full slide: activate the knob with a screen reader.
    await fireEvent(knob(), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    await act(async () => {});

    expect(onPaid).toHaveBeenCalledTimes(1);
    const [approval, request] = onPaid.mock.calls[0];
    expect(approval).toMatchObject({ decision: 'approved', channel: 'slide' });
    expect(approval.transactionId).toMatch(/^tx-/);
    expect(request.status).toBe('done');
    expect(readAuthorityLog().at(-1)).toMatchObject({ status: 'approved', amount: 650, transactionId: approval.transactionId, channel: 'slide' });
  });

  it('Cancel cancels the action and goes back; Back does the same', async () => {
    const { onCancelled } = await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => {});
    expect(onCancelled).toHaveBeenCalledWith(expect.objectContaining({ status: 'blocked', blockedReason: 'You cancelled this.' }));
    expect(readAction('pay-demo')?.status).toBe('blocked');
    expect(readApprovals().at(-1)?.decision).toBe('cancelled');

    await screen.unmount();
    const again = await renderScreen({ actionId: 'pay-2' });
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await act(async () => {});
    expect(again.onCancelled).toHaveBeenCalledTimes(1);
  });

  it('a failed payment shows "Payment didn\'t go through. You were not charged." and changes nothing', async () => {
    const { onPaid } = await renderScreen();
    failNextCall('execution', "Payment didn't go through. You were not charged.");
    await fireEvent(knob(), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    await screen.findByText("Payment didn't go through. You were not charged.");
    expect(onPaid).not.toHaveBeenCalled();
    expect(readAction('pay-demo')?.status).toBe('proposed');
    expect(readApprovals()).toEqual([]);
  });

  it('offline: the slide is disabled with "You\'re offline."', async () => {
    const { onPaid } = await renderScreen({ offline: true });
    expect(screen.getByText("You're offline.")).toBeTruthy();
    expect(knob().props.accessibilityState.disabled).toBe(true);
    await fireEvent(knob(), 'accessibilityAction', { nativeEvent: { actionName: 'activate' } });
    await act(async () => {});
    expect(onPaid).not.toHaveBeenCalled();
  });

  it('the reason pill opens 43 New limit when the route provides it', async () => {
    const onReasonPress = jest.fn();
    await renderScreen({ onReasonPress });
    await fireEvent.press(screen.getByTestId('reason-pill'));
    expect(onReasonPress).toHaveBeenCalledWith(expect.objectContaining({ id: 'pay-demo' }));
  });

  it('under the limit the pill only explains ("Your rule asks before paying") and does not open 43', async () => {
    registerRequest({ ...samplePaymentRequest, id: 'pay-low', payment: { ...samplePaymentRequest.payment!, amount: 620, autoLimit: 6450 } }, { ...samplePaymentAction, id: 'pay-low', amount: 620 });
    const onReasonPress = jest.fn();
    await render(<PaymentApprovalScreen actionId="pay-low" onPaid={jest.fn()} onCancelled={jest.fn()} onReasonPress={onReasonPress} />);
    await screen.findByText('₺620');
    await fireEvent.press(screen.getByTestId('reason-pill'));
    expect(onReasonPress).not.toHaveBeenCalled();
  });

  it('shows the loading state, then the error state with retry', async () => {
    setMockDelay(30);
    failNextCall('execution');
    await render(<PaymentApprovalScreen actionId="pay-demo" onPaid={jest.fn()} onCancelled={jest.fn()} />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    await screen.findByText('Bir şeyler ters gitti.');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('₺650');
  });
});
