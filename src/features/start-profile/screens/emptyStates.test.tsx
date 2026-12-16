import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { AppProvider } from '../app-context';
import * as data from '../data/personalization';
import ConnectedSourcesScreen from './ConnectedSourcesScreen';
import NotificationAndAutomationRulesScreen from './NotificationAndAutomationRulesScreen';
import { WhatILearnedScreen } from './WhatILearnedScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() } }));
jest.mock('@/components', () => ({ ...jest.requireActual('@/components'), useToast: () => jest.fn() }));
afterEach(() => jest.restoreAllMocks());

async function mount(node: React.ReactNode, lang: 'en' | 'tr') {
  return await render(<I18nProvider initialLang={lang}><AppProvider>{node}</AppProvider></I18nProvider>);
}

describe('BM-065 owned empty states', () => {
  it('explains missing sources in Turkish', async () => {
    jest.spyOn(data, 'readSourceItems').mockReturnValue([]);
    await mount(<ConnectedSourcesScreen />, 'tr');
    expect(screen.getByText('Henüz kaynak yok.')).toBeTruthy();
  });
  it('keeps rule creation available when there are no rules', async () => {
    jest.spyOn(data, 'readRules').mockReturnValue([]);
    await mount(<NotificationAndAutomationRulesScreen />, 'en');
    expect(screen.getByText('No rules yet. You can add a new rule.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'New rule' }));
    expect(screen.getByText('Describe when this rule should apply.')).toBeTruthy();
  });
  it('shows an empty category when learned facts are unavailable', async () => {
    jest.spyOn(data, 'readLearnedItems').mockReturnValue([]);
    await mount(<WhatILearnedScreen />, 'tr');
    expect(screen.getByText('Bu kategoride öğrenilmiş tercih yok.')).toBeTruthy();
  });
});
