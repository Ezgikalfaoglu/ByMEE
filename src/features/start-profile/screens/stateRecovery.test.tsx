import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import * as execution from '@/execution';
import * as data from '../data/personalization';
import { AppProvider } from '../app-context';
import ConnectedSourcesScreen from './ConnectedSourcesScreen';
import ForYouScreen from './ForYouScreen';
import NotificationAndAutomationRulesScreen from './NotificationAndAutomationRulesScreen';
import WhatILearnedScreen from './WhatILearnedScreen';

const mockToast = jest.fn();
jest.mock('@/execution', () => ({ ...jest.requireActual('@/execution'), proposeNow: jest.fn() }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('@/components', () => ({ ...jest.requireActual('@/components'), useToast: () => mockToast, confirm: jest.fn(async () => true) }));

async function mount(node: React.ReactNode) {
  await render(<I18nProvider initialLang="en"><AppProvider>{node}</AppProvider></I18nProvider>);
}
afterEach(() => { jest.restoreAllMocks(); mockToast.mockClear(); });

describe('BM-065 stale data and action failures', () => {
  it('reports a missing preference when correction fails', async () => {
    jest.spyOn(data, 'correctLearnedItem').mockReturnValue(false);
    await mount(<WhatILearnedScreen />);
    await fireEvent.press(screen.getAllByRole('button', { name: /^Correct / })[0]);
    await fireEvent.press(screen.getByRole('button', { name: 'Save correction' }));
    expect(mockToast).toHaveBeenCalledWith('Preference not found. The list was refreshed.');
  });
  it('reports a missing preference when forgetting fails', async () => {
    jest.spyOn(data, 'forgetLearnedItem').mockReturnValue(false);
    await mount(<WhatILearnedScreen />);
    await fireEvent.press(screen.getAllByRole('button', { name: /^Forget / })[0]);
    expect(mockToast).toHaveBeenCalledWith('Preference not found. The list was refreshed.');
  });
  it('does not claim a missing source was disconnected', async () => {
    jest.spyOn(data, 'setSourceConnection').mockReturnValue(false);
    await mount(<ConnectedSourcesScreen />);
    await fireEvent.press(screen.getAllByRole('button', { name: /^Disconnect / })[0]);
    expect(mockToast).toHaveBeenCalledWith('Source not found. The list was refreshed.');
  });
  it('reports a missing rule when toggling fails', async () => {
    jest.spyOn(data, 'setRuleEnabled').mockReturnValue(false);
    await mount(<NotificationAndAutomationRulesScreen />);
    await fireEvent(screen.getAllByRole('switch')[0], 'valueChange', false);
    expect(mockToast).toHaveBeenCalledWith('Rule not found. The list was refreshed.');
  });
  it('keeps suggestion review available after an execution error', async () => {
    jest.mocked(execution.proposeNow).mockImplementation(() => { throw new Error('Unavailable'); });
    await mount(<ForYouScreen />);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Review' })[0]);
    expect(mockToast).toHaveBeenCalledWith('Could not review this suggestion. Please try again.');
  });
});
