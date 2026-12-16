import { fireEvent, render, screen } from '@testing-library/react-native';
import { handle, type Env } from '../../../../server/src/handler';
import { getMode } from '@/execution/mode';
import { I18nProvider } from '@/i18n';
import { disconnectLive, fakeModel, sessionToken } from '@/model';
import { getStoredLiveSession, setStoredLiveSession } from '@/storage/settings';
import { understandRequest } from '@/features/assistant/lib/understoodFacts';
import { connectLiveMode, disconnectLiveMode, restoreLiveMode } from './liveMode';
import { AppProvider } from '../app-context';
import { SettingsAndAccountScreen } from '../screens/SettingsAndAccountScreen';

/**
 * Live mode from 16 Settings, end to end against the real server handler (BM-089) with the BM-087
 * fake model behind it: access code → session → Claude Haiku reads requests the rules cannot.
 */
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('@/components', () => ({ ...jest.requireActual('@/components'), useToast: () => jest.fn() }));

const env: Env = { ANTHROPIC_API_KEY: 'only-on-the-server', SESSION_SECRET: 'secret-for-tests', ACCESS_CODE: 'bee-2026' };
const realFetch = globalThis.fetch;
const model = fakeModel(() => '{"intent":"email_reply","person":"Hakan","when":{"weekday":5}}');

beforeEach(async () => {
  disconnectLive();
  await setStoredLiveSession(null);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
    handle(new Request(String(input), init), env, {
      callModel: (r) => model(r, new AbortController().signal),
      now: () => new Date(),
      log: () => undefined,
    })) as typeof fetch;
});
afterEach(() => { globalThis.fetch = realFetch; disconnectLive(); });

it('the access code gives a session that is saved (the code is not) and restored after a restart', async () => {
  await connectLiveMode('bee-2026', 'https://beemy.example');
  const saved = await getStoredLiveSession();
  expect(saved?.token).toBe(sessionToken());
  expect(JSON.stringify(saved)).not.toContain('bee-2026');
  expect(getMode()).toBe('live');

  disconnectLive(); // an app restart forgets memory
  expect(sessionToken()).toBeNull();
  await restoreLiveMode();
  expect(sessionToken()).toBe(saved?.token);

  await disconnectLiveMode();
  expect(await getStoredLiveSession()).toBeNull();
  expect(getMode()).toBe('research');
});

it('an expired saved session is dropped and the app stays in research mode', async () => {
  await setStoredLiveSession({ serverUrl: 'https://beemy.example', token: 't', expiresAt: '2020-01-01T00:00:00.000Z' });
  await restoreLiveMode();
  expect(sessionToken()).toBeNull();
  expect(getMode()).toBe('research');
  expect(await getStoredLiveSession()).toBeNull();
});

it('live: Haiku reads a request the rules cannot ("Hakan hocaya … yaz"); without a session the rules answer', async () => {
  const text = 'Hakan hocaya raporu cuma göndereceğimi yaz';
  expect((await understandRequest(text, 'tr')).goal).toBeNull();
  await connectLiveMode('bee-2026', 'https://beemy.example');
  const draft = await understandRequest(text, 'tr');
  expect(model.calls.at(-1)?.model).toBe('claude-haiku-5-5');
  expect(draft.goal).not.toBeNull();
  expect(draft.who ?? draft.goal).toMatch(/Hakan/);
});

it('16 Settings: a wrong code says so; the right code turns live mode on and it can be left', async () => {
  await render(<I18nProvider initialLang="en"><AppProvider><SettingsAndAccountScreen /></AppProvider></I18nProvider>);
  expect(screen.getByTestId('live-mode-off')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Access code'), 'guess');
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on live mode' }));
  expect(await screen.findByText('Wrong access code.')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('Access code'), 'bee-2026');
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on live mode' }));
  expect(await screen.findByText('On · Claude Haiku')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Leave live mode' }));
  expect(await screen.findByTestId('live-mode-off')).toBeTruthy();
});
