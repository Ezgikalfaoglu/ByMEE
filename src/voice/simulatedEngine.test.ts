import { SimulatedSpeechEngine, WORD_INTERVAL_MS, levelFor } from './simulatedEngine';
import type { SpeechEngineListeners } from './types';

function listeners(): SpeechEngineListeners & { partials: string[]; confirmed: string[]; levels: number[]; ended: number } {
  const l = {
    partials: [] as string[],
    confirmed: [] as string[],
    levels: [] as number[],
    ended: 0,
    onPartial(p: string, c: string) {
      l.partials.push(p);
      l.confirmed.push(c);
    },
    onLevel(level: number) {
      l.levels.push(level);
    },
    onEnd() {
      l.ended += 1;
    },
  };
  return l;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('SimulatedSpeechEngine (BM-015)', () => {
  it('emits a partial at least every 300 ms, the last word unconfirmed', async () => {
    const engine = new SimulatedSpeechEngine({ text: 'Book a hotel' });
    const l = listeners();
    await engine.start(l);

    expect(WORD_INTERVAL_MS).toBeLessThanOrEqual(300);
    jest.advanceTimersByTime(WORD_INTERVAL_MS);
    expect(l.partials).toEqual(['Book']);
    expect(l.confirmed).toEqual(['']);

    jest.advanceTimersByTime(WORD_INTERVAL_MS);
    expect(l.partials.at(-1)).toBe('Book a');
    expect(l.confirmed.at(-1)).toBe('Book');
    expect(l.levels.at(-1)).toBeGreaterThan(0);
  });

  it('stop() returns what was heard so far with its language', async () => {
    const engine = new SimulatedSpeechEngine({ text: "Antalya'ya 3 gece otel bul" });
    const l = listeners();
    await engine.start(l);
    jest.advanceTimersByTime(WORD_INTERVAL_MS * 3);

    const result = await engine.stop();
    expect(result).toEqual({ transcript: "Antalya'ya 3 gece", language: 'tr' });
    expect(l.levels.at(-1)).toBe(0);

    // Nothing more arrives after stop.
    const count = l.partials.length;
    jest.advanceTimersByTime(WORD_INTERVAL_MS * 5);
    expect(l.partials.length).toBe(count);
  });

  it('pause() keeps the text and resume() continues', async () => {
    const engine = new SimulatedSpeechEngine({ text: 'one two three four' });
    const l = listeners();
    await engine.start(l);
    jest.advanceTimersByTime(WORD_INTERVAL_MS * 2);
    engine.pause();
    expect(l.levels.at(-1)).toBe(0);

    jest.advanceTimersByTime(WORD_INTERVAL_MS * 5);
    expect(l.partials.at(-1)).toBe('one two');

    engine.resume();
    jest.advanceTimersByTime(WORD_INTERVAL_MS);
    expect(l.partials.at(-1)).toBe('one two three');
  });

  it('confirms everything and calls onEnd when the sample is finished', async () => {
    const engine = new SimulatedSpeechEngine({ text: 'one two' });
    const l = listeners();
    await engine.start(l);
    jest.advanceTimersByTime(WORD_INTERVAL_MS * 3);

    expect(l.partials.at(-1)).toBe('one two');
    expect(l.confirmed.at(-1)).toBe('one two');
    expect(l.ended).toBe(1);
    expect(l.levels.at(-1)).toBe(0);

    jest.advanceTimersByTime(WORD_INTERVAL_MS * 3);
    expect(l.ended).toBe(1);
    expect((await engine.stop()).transcript).toBe('one two');
  });

  it('uses the given language over detection', async () => {
    const engine = new SimulatedSpeechEngine({ text: 'Antalya', language: 'tr' });
    await engine.start(listeners());
    expect((await engine.stop()).language).toBe('tr');
  });

  it('levels grow with word length and stay within 0..1', () => {
    expect(levelFor('a')).toBeLessThan(levelFor('Kadıköy'));
    expect(levelFor('Kadıköy')).toBeLessThan(levelFor('internationally'));
    expect(levelFor('internationally')).toBeLessThanOrEqual(1);
    expect(levelFor('₺600')).toBeGreaterThan(0);
  });
});
