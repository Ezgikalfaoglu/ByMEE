import { WebSpeechEngine } from './webEngine';
import type { BrowserRecognition } from './webRecognizer';

it('18 on the web: live words while you talk, the whole sentence and its language on stop', async () => {
  const r: BrowserRecognition = { lang: '', continuous: false, interimResults: false, maxAlternatives: 1, onresult: null, onerror: null, onend: null, start: jest.fn(), stop: jest.fn(), abort: jest.fn() };
  const engine = new WebSpeechEngine('en', () => r);
  const partials: string[] = [];
  await engine.start({ onPartial: (p) => partials.push(p), onLevel: () => undefined });
  const say = (t: string, isFinal: boolean) => r.onresult?.({ resultIndex: 0, results: { length: 1, 0: { isFinal, length: 1, 0: { transcript: t } } } });
  say('Kadıköy', false);
  say("Kadıköy'de masa ayarla", true);
  say('cumartesi', false);
  expect(partials.at(-1)).toBe("Kadıköy'de masa ayarla cumartesi");
  expect(r.lang).toBe('en-US');
  await expect(engine.stop()).resolves.toEqual({ transcript: "Kadıköy'de masa ayarla cumartesi", language: 'tr' });
});
