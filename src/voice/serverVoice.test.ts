import { pieces, resetServerVoice, serverVoiceOn, speakNatural } from './serverVoice';

jest.mock('@/model', () => ({ liveServer: () => null }));

describe('Beemy natural voice (BM-107)', () => {
  afterEach(() => {
    (global as { fetch?: unknown }).fetch = undefined;
  });

  it('splits long lines at sentence ends', () => {
    const long = `${'Bir cümle burada. '.repeat(30)}Son.`;
    const out = pieces(long);
    expect(out.length).toBeGreaterThan(1);
    out.forEach((p) => expect(p.length).toBeLessThanOrEqual(380));
    expect(out.join(' ').replace(/\s+/g, ' ')).toBe(long.replace(/\s+/g, ' ').trim());
  });

  it('falls back to the phone voice and stops asking when the server has no key', async () => {
    resetServerVoice(true);
    const fetchMock = jest.fn(async () => new Response('{}', { status: 503 }));
    (global as { fetch?: unknown }).fetch = fetchMock;
    expect(await speakNatural('Merhaba.', 'tr')).toBe('fallback');
    expect(serverVoiceOn()).toBe(false);
    expect(await speakNatural('Merhaba.', 'tr')).toBe('fallback');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('uses the phone voice for a line when the network fails, and tries again next time', async () => {
    resetServerVoice(true);
    (global as { fetch?: unknown }).fetch = jest.fn(async () => {
      throw new Error('offline');
    });
    expect(await speakNatural('Merhaba.', 'tr')).toBe('fallback');
    expect(serverVoiceOn()).toBe(true);
  });

  it('is off in the native app for now', async () => {
    resetServerVoice(false);
    expect(await speakNatural('Hi.', 'en')).toBe('fallback');
  });
});
