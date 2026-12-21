import { currentLiveSession, disconnectLive } from '@/model';
import { createMemoryBackend, getStoredProfile, setStorageBackend } from '@/storage/settings';
import { finishSocialSignIn, signInErrorText, startSocialSignIn } from './socialSignIn';

const SERVER = 'https://beemy.example';
const res = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body }) as unknown as Response;

beforeEach(() => {
  setStorageBackend(createMemoryBackend());
  disconnectLive();
});

it("Google: asks the server for Google's page and opens it", async () => {
  const opened: string[] = [];
  const fetchFn = jest.fn(async () => res(200, { authUrl: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' }));
  await expect(startSocialSignIn('google', SERVER, (u) => opened.push(u), fetchFn as unknown as typeof fetch)).resolves.toEqual({ ok: false, reason: 'redirecting' });
  expect(fetchFn).toHaveBeenCalledWith(`${SERVER}/auth/google/start`, expect.objectContaining({ method: 'POST' }));
  expect(opened).toEqual(['https://accounts.google.com/o/oauth2/v2/auth?x=1']);
});

it('Apple before it is set up on the server: says so, opens nothing', async () => {
  const opened: string[] = [];
  const fetchFn = jest.fn(async () => res(503, { error: 'apple_not_set_up' }));
  await expect(startSocialSignIn('apple', SERVER, (u) => opened.push(u), fetchFn as unknown as typeof fetch)).resolves.toEqual({ ok: false, reason: 'not_set_up' });
  expect(opened).toEqual([]);
});

it('back with a ticket: live mode is on and the profile has the name and e-mail', async () => {
  const fetchFn = jest
    .fn()
    .mockResolvedValueOnce(res(404, {}))
    .mockResolvedValueOnce(res(200, { token: 'tok', expiresAt: '2099-01-01T00:00:00Z', email: 'elif@example.com', name: 'Elif Yılmaz', provider: 'google' }));
  const who = await finishSocialSignIn('ticket-123456789012345678', SERVER, fetchFn as unknown as typeof fetch, async () => undefined);
  expect(who).toEqual({ email: 'elif@example.com', name: 'Elif Yılmaz', provider: 'google' });
  expect(currentLiveSession()?.token).toBe('tok');
  await expect(getStoredProfile()).resolves.toMatchObject({ name: 'Elif Yılmaz', email: 'elif@example.com' });
});

it('a refused account gets a plain reason in both languages', () => {
  expect(signInErrorText('not_allowed', true)).toContain('test kullanıcısı');
  expect(signInErrorText('cancelled', false)).toBe('Sign-in was cancelled.');
});
