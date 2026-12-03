import { fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { colors } from '@/theme';
import { resetAuthorityMock, saveRule } from '../../authority/data/authority.mock';
import { createDefaultRule, setLimit } from '../../authority/lib/authority';
import { advancePlan, resetPlanMock } from '../data/plan.mock';
import { AgentsScreen } from './AgentsScreen';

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
  resetPlanMock();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

async function renderScreen() {
  const onBack = jest.fn();
  const onAgentPress = jest.fn();
  await render(<AgentsScreen taskId="demo" onBack={onBack} onAgentPress={onAgentPress} />);
  await screen.findByTestId('limits-card');
  return { onBack, onAgentPress };
}

const bg = (testID: string) => {
  const style = screen.getByTestId(testID).props.style;
  return (Array.isArray(style) ? Object.assign({}, ...style.flat().filter(Boolean)) : style).backgroundColor;
};

describe('23 · Agents (BM-035)', () => {
  it('shows the heading, the four cards with status and last action, and the limits', async () => {
    await renderScreen();
    for (const text of [
      'Agents', '4 agents on your Antalya trip',
      'Calendar', 'Jun 12–15 is free', 'Flights', 'TK 2412 · ₺2.340',
      'Prices', 'Comparing 3 hotels', 'Waiting for you',
      'Working', 'Needs you',
      'What each agent may do', 'Up to ₺5.000', 'Drafts only', 'Always asks you',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getAllByText('Done')).toHaveLength(2);
    expect(screen.getAllByText('Booking')).toHaveLength(2); // the card and the limits row
    expect(screen.getByRole('button', { name: 'Booking, Needs you, Waiting for you' })).toBeTruthy();
  });

  it('card colour follows the status: Done mint, Working sky, Needs you amber', async () => {
    await renderScreen();
    expect(bg('agent-calendar')).toBe(colors.successSoft);
    expect(bg('agent-prices')).toBe(colors.infoSoft);
    expect(bg('agent-booking')).toBe(colors.amberSoft);
  });

  it('the limits come from the task rule and follow it', async () => {
    await saveRule(setLimit(createDefaultRule({ id: 'demo', title: 'Antalya trip', shareRecipients: [], endsAt: null }), 8000), 'Antalya trip');
    await renderScreen();
    expect(screen.getByText('Up to ₺8.000')).toBeTruthy();
  });

  it('a finished agent turns Done after its step completes', async () => {
    advancePlan('demo');
    advancePlan('demo');
    await renderScreen();
    expect(bg('agent-prices')).toBe(colors.successSoft);
    expect(screen.getAllByText('Done')).toHaveLength(3);
  });

  it('tapping an agent opens the log filtered by it; Back returns to 22', async () => {
    const { onAgentPress, onBack } = await renderScreen();
    await fireEvent.press(screen.getByTestId('agent-flights'));
    expect(onAgentPress).toHaveBeenCalledWith(expect.objectContaining({ name: 'flights' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows the loading state, then the error state with retry', async () => {
    setMockDelay(30);
    failNextCall('tasks');
    await render(<AgentsScreen taskId="demo" onBack={jest.fn()} onAgentPress={jest.fn()} />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    await screen.findByText('Bir şeyler ters gitti.');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByTestId('limits-card');
  });
});
