import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nProvider } from '@/i18n';
import { AppProvider } from '@/features/start-profile/app-context';
import { readTalk, resetTalk, setCollapsed } from '@/voice/conversation';
import { barText, VoiceBar } from './VoiceBar';

let mockPath = '/home';
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));
jest.mock('@/features/start-profile/components/BeemyIllustration', () => ({ BeemyIllustration: () => null }));
jest.mock('@/voice/speak', () => ({ speak: jest.fn(async () => undefined), speakAll: jest.fn(async () => undefined), stopSpeaking: jest.fn(async () => undefined) }));

const wrap = (ui: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <I18nProvider initialLang="tr"><AppProvider>{ui}</AppProvider></I18nProvider>
  </SafeAreaProvider>
);

beforeEach(() => {
  resetTalk();
  mockPath = '/home';
});

it('small round button at the top; tap opens the bar with listen, mute, talk and make small', async () => {
  await render(wrap(<VoiceBar />));
  await act(async () => { fireEvent.press(screen.getByTestId('voicebar-mini')); });
  expect(screen.getByTestId('voicebar')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('voicebar-mute')); });
  expect(readTalk().muted).toBe(true);
  expect(screen.getByText('Sesim kapalı.')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('voicebar-collapse')); });
  expect(screen.getByTestId('voicebar-mini')).toBeTruthy();
});

it('the talk button says when this browser cannot listen', async () => {
  await render(wrap(<VoiceBar />));
  await act(async () => { setCollapsed(false); });
  await act(async () => { fireEvent.press(screen.getByTestId('voicebar-talk')); });
  expect(screen.getByText('Bu tarayıcı dinleyemiyor. Chrome ya da Edge dene.')).toBeTruthy();
});

it('hidden on the voice screen and before sign-in', async () => {
  mockPath = '/voice';
  await render(wrap(<VoiceBar />));
  expect(screen.queryByTestId('voicebar-mini')).toBeNull();
});

it('says what it hears while you talk, and "mm-hmm" on a pause', () => {
  const base = { muted: false, collapsed: false, said: '', problem: '' as const };
  expect(barText({ ...base, phase: 'hearing', heard: 'annemin doğum günü' }, false, '', true)).toBe('annemin doğum günü');
  expect(barText({ ...base, phase: 'backchannel', heard: '' }, false, '', false)).toBe("Mm-hmm, I'm listening…");
});
