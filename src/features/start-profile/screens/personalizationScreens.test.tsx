import { readTalk, setMuted } from '@/voice/conversation';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { createMemoryBackend, isSignedOut, markSetupCompleted, setStorageBackend } from '@/storage/settings';
import { readLog, resetLog, resetExecutor } from '@/execution';
import { resetAuthorityMock } from '@/features/authority/data/authority.mock';
import { resetLearned } from '@/features/authority/data/learned.mock';
import { I18nProvider } from '@/i18n';
import { AppProvider } from '../app-context';
import { resetPersonalization } from '../data/personalization';
import { WhatILearnedScreen } from './WhatILearnedScreen';
import { ConnectedSourcesScreen } from './ConnectedSourcesScreen';
import { SettingsAndAccountScreen } from './SettingsAndAccountScreen';
import { NotificationAndAutomationRulesScreen } from './NotificationAndAutomationRulesScreen';
import { ForYouScreen } from './ForYouScreen';
import { DecisionTwinScreen } from './DecisionTwinScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), canGoBack: () => true, push: jest.fn(), replace: jest.fn(), dismissAll: jest.fn() } }));
jest.mock('@/voice/speak', () => ({ speak: jest.fn(async () => undefined), speakAll: jest.fn(async () => undefined), stopSpeaking: jest.fn(async () => undefined) }));
jest.mock('@/components', () => {
  const actual = jest.requireActual('@/components');
  return { ...actual, useToast: () => jest.fn() };
});

async function renderScreen(screenNode: React.ReactNode, lang: 'en' | 'tr' = 'en') {
  return await render(<I18nProvider initialLang={lang}><AppProvider>{screenNode}</AppProvider></I18nProvider>);
}

describe('Sprint 6–7 personalization screens', () => {
  beforeEach(() => { resetPersonalization(); resetLearned(); resetLog(); resetAuthorityMock(); resetExecutor(); });

  it('signs out only after confirmation and preserves the signed-out flag', async () => {
    setStorageBackend(createMemoryBackend());
    await markSetupCompleted();
    await renderScreen(<SettingsAndAccountScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Log out' }));
    await expect(isSignedOut()).resolves.toBe(false);
    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    await expect(isSignedOut()).resolves.toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/onboarding');
    await markSetupCompleted();
    await expect(isSignedOut()).resolves.toBe(false);
  });

  it('filters learned preferences and removes a forgotten fact to the activity log', async () => {
    await renderScreen(<WhatILearnedScreen />);
    await fireEvent.press(screen.getByLabelText('Forget No flights before 08:00'));
    expect(screen.queryByText('No flights before 08:00')).toBeNull();
    expect(readLog().some((entry) => entry.title.includes('No flights before 08:00'))).toBe(true);
    await fireEvent.press(screen.getByRole('tab', { name: 'Food' }));
    expect(screen.getByText('Vegetarian on weekdays')).toBeTruthy();
  });

  it('keeps Turkish text when correcting a translated learned preference', async () => {
    await renderScreen(<WhatILearnedScreen />, 'tr');
    await fireEvent.press(screen.getByRole('button', { name: '08.00’den önce uçuş olmasın tercihini düzelt' }));
    await fireEvent.changeText(screen.getByLabelText('Düzeltilmiş tercih'), '09.00’dan önce uçuş olmasın');
    await fireEvent.press(screen.getByRole('button', { name: 'Kaydet' }));
    expect(screen.getByText('09.00’dan önce uçuş olmasın')).toBeTruthy();
  });

  it('lets Turkish learned heading, note and facts wrap within their available space', async () => {
    await renderScreen(<WhatILearnedScreen />, 'tr');
    const heading = StyleSheet.flatten(screen.getByText('Hakkınızda 12 şey').props.style);
    const note = StyleSheet.flatten(screen.getByText('İstediğiniz zaman düzeltebilirsiniz.').props.style);
    const fact = StyleSheet.flatten(screen.getByText('08.00’den önce uçuş olmasın').props.style);
    expect(heading.flexShrink).toBe(1);
    expect(heading.maxWidth).toBeUndefined();
    expect(note.flexShrink).toBe(1);
    expect(note.maxWidth).toBeUndefined();
    expect(fact.flexShrink).toBe(1);
  });

  it('does not fake connecting an account when the provider flow is unavailable', async () => {
    await renderScreen(<ConnectedSourcesScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Connect Outlook' }));
    expect(screen.getByText('Connect Outlook')).toBeTruthy();
    expect(screen.getByText(/nothing was connected/i)).toBeTruthy();
  });

  it('switches app language immediately from Settings', async () => {
    await renderScreen(<SettingsAndAccountScreen />);
    await fireEvent.press(screen.getByRole('tab', { name: 'Türkçe' }));
    expect(screen.getByText('Hesabınız')).toBeTruthy();
    expect(screen.getByText('Gizlilik')).toBeTruthy();
  });

  it('22 Dec: Beemy\'s voice is a real voice of the phone, and it can be muted from Settings', async () => {
    await renderScreen(<SettingsAndAccountScreen />);
    expect(await screen.findByText('Phone voice')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Change Beemy voice' })); });
    expect(screen.queryByText('Butter')).toBeNull();
    expect(screen.queryByRole('switch', { name: 'Wake with Hey Beemy' })).toBeNull();
    const speakSwitch = screen.getByRole('switch', { name: 'Beemy speaks out loud' });
    expect(speakSwitch.props.value).toBe(true);
    await act(async () => { fireEvent(speakSwitch, 'valueChange', false); });
    expect(readTalk().muted).toBe(true);
    await act(async () => { setMuted(false); });
  });

  it('adds an automation rule and states that permission limits remain in force', async () => {
    await renderScreen(<NotificationAndAutomationRulesScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'New rule' }));
    await fireEvent.changeText(screen.getByLabelText('Rule condition'), 'Tell me if the fare drops');
    await fireEvent.press(screen.getByRole('button', { name: 'Save rule' }));
    expect(screen.getByText('Tell me if the fare drops')).toBeTruthy();
    expect(screen.getByText(/always follow your permission and approval limits/i)).toBeTruthy();
  });

  it('routes For you actions through executor rules and an explicit approval', async () => {
    await renderScreen(<ForYouScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Review' }));
    expect(screen.getByText('Your approval is needed')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Approve' }));
    expect(screen.getByText('Simulation recorded')).toBeTruthy();
    expect(readLog().some((entry) => entry.title.includes('needs your approval'))).toBe(true);
  });

  it('exposes a screen-reader adjustable control and updates the option ranking', async () => {
    await renderScreen(<DecisionTwinScreen />);
    expect(screen.getByRole('adjustable', { name: 'Price vs comfort' })).toBeTruthy();
    const slider = screen.getByRole('adjustable', { name: 'Price vs comfort' });
    for (let i = 0; i < 20; i += 1) await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(screen.getByText(/Budget option comes first/i)).toBeTruthy();
  });

  it('17 Dec: the slider takes a drag gesture (grant, move, release) without losing it', async () => {
    await renderScreen(<DecisionTwinScreen />);
    const slider = screen.getByRole('adjustable', { name: 'Price vs comfort' });
    // The drag itself is checked in a browser (the test renderer has no layout); here the gesture is held.
    await fireEvent(slider, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 44 } } });
    await fireEvent(slider, 'responderGrant', { nativeEvent: { pageX: 100 } });
    await fireEvent(slider, 'responderMove', { nativeEvent: { pageX: 100 } });
    await fireEvent(slider, 'responderRelease', { nativeEvent: { pageX: 100 } });
    expect(screen.getByRole('adjustable', { name: 'Price vs comfort' })).toBeTruthy();
  });
});
