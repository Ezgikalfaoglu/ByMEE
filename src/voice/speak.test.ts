jest.mock(
  'expo-speech',
  () => ({ speak: jest.fn(), stop: jest.fn(async () => undefined), isSpeakingAsync: jest.fn(async () => false) }),
  { virtual: true },
);

type SpeakOptions = {
  language?: string;
  onDone?: () => void;
  onStopped?: () => void;
  onError?: (e: Error) => void;
};
const Speech = jest.requireMock('expo-speech') as {
  speak: jest.Mock<void, [string, SpeakOptions]>;
  stop: jest.Mock<Promise<void>, []>;
  isSpeakingAsync: jest.Mock<Promise<boolean>, []>;
};
const mockSpeak = Speech.speak;
const mockStop = Speech.stop;

import { isSpeaking, speak, speakAll, stopSpeaking } from './speak';

beforeEach(() => jest.clearAllMocks());

describe('speak (BM-015)', () => {
  it('speaks in the detected language and resolves when done', async () => {
    mockSpeak.mockImplementation((_text, options) => options.onDone?.());
    await speak('Booked. Your room is confirmed.');
    expect(mockSpeak).toHaveBeenCalledWith(
      'Booked. Your room is confirmed.',
      expect.objectContaining({ language: 'en-US' }),
    );

    await speak('Rezervasyon tamam, odanız onaylandı.');
    expect(mockSpeak).toHaveBeenLastCalledWith(
      'Rezervasyon tamam, odanız onaylandı.',
      expect.objectContaining({ language: 'tr-TR' }),
    );
  });

  it('a given language wins over detection', async () => {
    mockSpeak.mockImplementation((_text, options) => options.onDone?.());
    await speak('Antalya', { language: 'tr' });
    expect(mockSpeak).toHaveBeenLastCalledWith('Antalya', expect.objectContaining({ language: 'tr-TR' }));
  });

  it('resolves when the reply is interrupted and rejects on an engine error', async () => {
    mockSpeak.mockImplementationOnce((_text, options) => options.onStopped?.());
    await expect(speak('Hello')).resolves.toBeUndefined();

    mockSpeak.mockImplementationOnce((_text, options) => options.onError?.(new Error('no voice')));
    await expect(speak('Hello')).rejects.toThrow('no voice');
  });

  it('does nothing for empty text', async () => {
    await speak('   ');
    expect(mockSpeak).not.toHaveBeenCalled();
  });

  it('stopSpeaking and isSpeaking pass through', async () => {
    await stopSpeaking();
    expect(mockStop).toHaveBeenCalled();
    expect(await isSpeaking()).toBe(false);
  });
});

describe('speakAll (22 Dec: one flowing reply)', () => {
  it('queues every sentence at once and resolves after the last one', async () => {
    const calls: { text: string; options: SpeakOptions }[] = [];
    mockSpeak.mockImplementation((text, options) => { calls.push({ text, options }); });
    const done = speakAll(['Merhaba.', 'Tatilin hazır.'], { language: 'tr' });
    expect(calls.map((c) => c.text)).toEqual(['Merhaba.', 'Tatilin hazır.']);
    expect(calls[0].options.onDone).toBeUndefined();
    calls[1].options.onDone?.();
    await expect(done).resolves.toBeUndefined();
  });
});
