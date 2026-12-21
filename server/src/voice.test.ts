import { handle, type Env } from './handler';
import { MAX_VOICE_CHARS, readVoiceRequest } from './voice';

class MemoryKV {
  data = new Map<string, string>();
  async get(k: string) { return this.data.get(k) ?? null; }
  async put(k: string, v: string) { this.data.set(k, v); }
  async delete(k: string) { this.data.delete(k); }
}

const ORIGIN = 'https://ezgikalfaoglu.github.io';
const make = (over: Partial<Env> = {}) => {
  const kv = new MemoryKV();
  const env = { ANTHROPIC_API_KEY: 'k', SESSION_SECRET: 's'.repeat(32), ACCESS_CODE: 'code', ALLOWED_ORIGINS: ORIGIN, GOOGLE_TOKENS: kv, ELEVENLABS_API_KEY: 'eleven', ...over } as Env;
  const calls: { url: string; body: string; key: string | null }[] = [];
  const fetchFake = async (url: string, init?: RequestInit) => {
    calls.push({ url, body: String(init?.body), key: new Headers(init?.headers).get('xi-api-key') });
    return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } });
  };
  const deps = { callModel: async () => { throw new Error('no'); }, now: () => new Date('2026-12-22T00:00:00Z'), log: () => undefined, fetch: fetchFake };
  const ask = (body: unknown, origin: string | null = ORIGIN) =>
    handle(new Request('https://x.dev/voice', { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), 'cf-connecting-ip': '1.2.3.4' }, body: JSON.stringify(body) }), env, deps as never);
  return { env, kv, calls, ask };
};

describe('POST /voice (BM-107)', () => {
  it('reads a line with ElevenLabs for the web demo and keeps the key on the server', async () => {
    const t = make();
    const res = await t.ask({ text: 'Merhaba, ben Beemy.', language: 'tr' });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('audio/mpeg');
    expect(res.headers.get('access-control-allow-origin')).toBe(ORIGIN);
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0].url).toContain('api.elevenlabs.io/v1/text-to-speech/');
    expect(t.calls[0].key).toBe('eleven');
    expect(JSON.parse(t.calls[0].body)).toMatchObject({ text: 'Merhaba, ben Beemy.', language_code: 'tr' });
  });

  it('serves the same line again from the store without a second call', async () => {
    const t = make();
    await t.ask({ text: 'Tamam.', language: 'tr' });
    const again = await t.ask({ text: 'Tamam.', language: 'tr' });
    expect(again.status).toBe(200);
    expect(again.headers.get('x-beemy-voice')).toBe('cache');
    expect(new Uint8Array(await again.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
    expect(t.calls).toHaveLength(1);
  });

  it('refuses callers that are neither the demo nor signed in, and says when it is not set up', async () => {
    expect((await make().ask({ text: 'hi' }, 'https://evil.example')).status).toBe(401);
    expect((await make().ask({ text: 'hi' }, null)).status).toBe(401);
    expect((await make({ ELEVENLABS_API_KEY: undefined }).ask({ text: 'hi' })).status).toBe(503);
  });

  it('keeps lines short and stops at the daily limit', async () => {
    expect(typeof readVoiceRequest({ text: 'a'.repeat(MAX_VOICE_CHARS + 1) })).toBe('string');
    const t = make({ VOICE_DAILY_CHARS: '10' });
    expect((await t.ask({ text: 'abcdefgh' })).status).toBe(200);
    expect((await t.ask({ text: 'ijklmnop' })).status).toBe(429);
  });
});
