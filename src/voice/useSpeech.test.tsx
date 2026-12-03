jest.mock('expo-audio', () => ({
  getRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
}), { virtual: true });

import { act, renderHook } from '@testing-library/react-native';
import { resetVoiceDevSettings, setVoiceDevSettings } from './devSettings';
import { SimulatedSpeechEngine, WORD_INTERVAL_MS } from './simulatedEngine';
import { useSpeech } from './useSpeech';

beforeEach(() => {
  jest.useFakeTimers();
  resetVoiceDevSettings();
});
afterEach(() => jest.useRealTimers());

const tick = (ms: number) => act(() => jest.advanceTimersByTime(ms));

describe('useSpeech (BM-015)', () => {
  it('starts idle and listens after start() with live partial text', async () => {
    const { result } = await renderHook(() =>
      useSpeech({ engine: new SimulatedSpeechEngine({ text: 'Book a hotel in Antalya' }) }),
    );
    expect(result.current.state).toBe('idle');

    await act(() => result.current.start());
    expect(result.current.state).toBe('listening');

    await tick(WORD_INTERVAL_MS);
    expect(result.current.partial).toBe('Book');
    expect(result.current.confirmed).toBe('');
    expect(result.current.level).toBeGreaterThan(0);

    await tick(WORD_INTERVAL_MS);
    expect(result.current.partial).toBe('Book a');
    expect(result.current.confirmed).toBe('Book');
  });

  it('stop() goes through thinking and returns the final transcript and language', async () => {
    const { result } = await renderHook(() =>
      useSpeech({ engine: new SimulatedSpeechEngine({ text: "Antalya'ya 3 gece otel bul" }) }),
    );
    await act(() => result.current.start());
    await tick(WORD_INTERVAL_MS * 5);

    let final: Awaited<ReturnType<typeof result.current.stop>> = null;
    await act(async () => {
      final = await result.current.stop();
    });

    expect(final).toEqual({ transcript: "Antalya'ya 3 gece otel bul", language: 'tr' });
    expect(result.current.final).toEqual(final);
    expect(result.current.state).toBe('idle');
    expect(result.current.level).toBe(0);
  });

  it('pause() keeps the text and start() resumes', async () => {
    const { result } = await renderHook(() =>
      useSpeech({ engine: new SimulatedSpeechEngine({ text: 'one two three four' }) }),
    );
    await act(() => result.current.start());
    await tick(WORD_INTERVAL_MS * 2);

    await act(async () => result.current.pause());
    expect(result.current.state).toBe('paused');
    expect(result.current.level).toBe(0);
    await tick(WORD_INTERVAL_MS * 4);
    expect(result.current.partial).toBe('one two');

    await act(() => result.current.start());
    expect(result.current.state).toBe('listening');
    await tick(WORD_INTERVAL_MS);
    expect(result.current.partial).toBe('one two three');
  });

  it('pauses by itself when the speech ends and reports it', async () => {
    const onEnd = jest.fn();
    const { result } = await renderHook(() =>
      useSpeech({ onEnd, engine: new SimulatedSpeechEngine({ text: 'one two' }) }),
    );
    await act(() => result.current.start());
    await tick(WORD_INTERVAL_MS * 3);

    expect(result.current.state).toBe('paused');
    expect(result.current.confirmed).toBe('one two');
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('denied permission gives state denied and does not record', async () => {
    setVoiceDevSettings({ simulateDeniedPermission: true });
    const engine = new SimulatedSpeechEngine({ text: 'should not run' });
    const startSpy = jest.spyOn(engine, 'start');
    const { result } = await renderHook(() => useSpeech({ engine }));

    await act(() => result.current.start());
    expect(result.current.state).toBe('denied');
    expect(startSpy).not.toHaveBeenCalled();
    expect(await result.current.stop()).toBeNull();
  });

  it('uses the sample transcript from the dev settings when no engine is given', async () => {
    setVoiceDevSettings({ sampleId: 'hotel-tr' });
    const { result } = await renderHook(() => useSpeech());
    await act(() => result.current.start());
    await tick(WORD_INTERVAL_MS * 20);

    let final: Awaited<ReturnType<typeof result.current.stop>> = null;
    await act(async () => {
      final = await result.current.stop();
    });
    expect(final).toEqual({
      transcript: "Antalya'ya 3 gece otel bul, 15 ile 18 Aralık arası, bütçe 8.450 lira",
      language: 'tr',
    });
  });

  it('reports an error when the sample switch is off and no native engine exists', async () => {
    setVoiceDevSettings({ useSampleTranscript: false });
    const { result } = await renderHook(() => useSpeech());
    await act(() => result.current.start());

    expect(result.current.state).toBe('idle');
    expect(result.current.error?.name).toBe('NoSpeechEngineError');
  });

  it('reset() clears everything and cancels the engine', async () => {
    const engine = new SimulatedSpeechEngine({ text: 'one two three' });
    const cancelSpy = jest.spyOn(engine, 'cancel');
    const { result } = await renderHook(() => useSpeech({ engine }));
    await act(() => result.current.start());
    await tick(WORD_INTERVAL_MS * 2);

    await act(async () => result.current.reset());
    expect(cancelSpy).toHaveBeenCalled();
    expect(result.current.state).toBe('idle');
    expect(result.current.partial).toBe('');
    expect(result.current.final).toBeNull();
  });

  it('stops the microphone when the screen unmounts', async () => {
    const engine = new SimulatedSpeechEngine({ text: 'one two three' });
    const cancelSpy = jest.spyOn(engine, 'cancel');
    const { result, unmount } = await renderHook(() => useSpeech({ engine }));
    await act(() => result.current.start());
    await act(async () => unmount());
    expect(cancelSpy).toHaveBeenCalled();
  });
});
