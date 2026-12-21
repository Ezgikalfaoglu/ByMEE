import { connectSpeech, finishTurnNow, isEcho, noteSaying, onUtterance, readTalk, resetTalk, setMuted, setRecognitionFactory, startTalking, stopTalking, BACKCHANNEL_MS } from './conversation';
import type { BrowserRecognition } from './webRecognizer';

/** A browser recogniser the test drives by hand. */
function fakeRecognition() {
  const r: BrowserRecognition & { said: (text: string, final: boolean) => void; started: number } = {
    lang: '', continuous: false, interimResults: false, maxAlternatives: 1,
    onresult: null, onerror: null, onend: null, started: 0,
    start() { r.started += 1; }, stop() {}, abort() {},
    said(text, final) {
      r.onresult?.({ resultIndex: 0, results: { length: 1, 0: { isFinal: final, length: 1, 0: { transcript: text } } } });
    },
  };
  return r;
}

let rec: ReturnType<typeof fakeRecognition>;
const interrupt = jest.fn();
const murmur = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  resetTalk();
  rec = fakeRecognition();
  setRecognitionFactory(() => rec);
  interrupt.mockClear();
  murmur.mockClear();
  connectSpeech({ interrupt, murmur });
});
afterEach(() => {
  stopTalking();
  jest.useRealTimers();
});

it('opens the microphone in the app language and keeps the bar open', () => {
  startTalking('tr');
  expect(rec.lang).toBe('tr-TR');
  expect(rec.continuous).toBe(true);
  expect(readTalk()).toMatchObject({ phase: 'listening', collapsed: false });
});

it('you start talking while Beemy talks: Beemy stops (barge-in) and shows what it hears', () => {
  startTalking('tr');
  noteSaying('Haziran tatilin hazır.');
  rec.said('Bir dakika', false);
  expect(interrupt).toHaveBeenCalledTimes(1);
  expect(readTalk()).toMatchObject({ phase: 'hearing', heard: 'Bir dakika' });
});

it("Beemy's own voice coming back through the speakers is ignored", () => {
  startTalking('tr');
  noteSaying('Haziran tatilin hazır, toplam on iki bin lira.');
  rec.said('haziran tatilin hazır', false);
  expect(interrupt).not.toHaveBeenCalled();
  expect(readTalk().phase).toBe('listening');
  expect(isEcho('annemin doğum günü', 'Haziran tatilin hazır.')).toBe(false);
});

it('a short pause: "mm-hmm, I am listening", said once in Beemy\'s voice', () => {
  startTalking('tr');
  rec.said('annemin doğum günü için', false);
  jest.advanceTimersByTime(BACKCHANNEL_MS + 10);
  expect(readTalk().phase).toBe('backchannel');
  expect(murmur).toHaveBeenCalledWith('Hı hı.', 'tr');
});

it('muted: the mm-hmm shows but is not said', () => {
  setMuted(true);
  startTalking('en');
  rec.said('find a gift for my mum', false);
  jest.advanceTimersByTime(BACKCHANNEL_MS + 10);
  expect(readTalk().phase).toBe('backchannel');
  expect(murmur).not.toHaveBeenCalled();
});

it('when you finish, what you said goes to the open screen, then Beemy listens again', async () => {
  const got: string[] = [];
  const give = onUtterance((text, lang) => { got.push(`${lang}:${text}`); });
  startTalking('tr');
  rec.said('Annemin doğum günü', true);
  rec.said('hediyesine bak', true);
  await finishTurnNow();
  expect(got).toEqual(['tr:Annemin doğum günü hediyesine bak']);
  expect(readTalk()).toMatchObject({ phase: 'listening', said: 'Annemin doğum günü hediyesine bak' });
  give();
});

it('a refused microphone says why and closes', () => {
  startTalking('en');
  rec.onerror?.({ error: 'not-allowed' });
  expect(readTalk()).toMatchObject({ phase: 'off', problem: 'denied' });
});

it('the browser ends a session after a silence: it listens again by itself', () => {
  startTalking('en');
  rec.onend?.();
  expect(rec.started).toBe(2);
  stopTalking();
  rec.onend?.();
  expect(rec.started).toBe(2);
});
