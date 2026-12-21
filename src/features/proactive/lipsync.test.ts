import { mouthAt, mouthTimeline } from './lipsync';

it('reads the Turkish vowels as mouth shapes: open for a/e, round for o/u, narrow for ı/i, shut at a full stop', () => {
  const beats = mouthTimeline('Kaş. Ou');
  expect(beats.map((b) => b.mouth)).toEqual(['m1', 'm3', 'm1', 'rest', 'm1', 'm4']);
  expect(mouthAt(beats, 0)).toBe('m1');
  expect(mouthAt([], 500)).toBe('rest');
});

it('keeps moving for the whole sentence and loops if the voice is slower than the estimate', () => {
  const beats = mouthTimeline('Haziran tatilin hazır.');
  const total = beats.reduce((n, b) => n + b.ms, 0);
  expect(total).toBeGreaterThan(1000);
  const seen = new Set(Array.from({ length: 40 }, (_, i) => mouthAt(beats, i * 50)));
  expect(seen.size).toBeGreaterThanOrEqual(2);
  expect(mouthAt(beats, total + 1)).toBe(mouthAt(beats, 1));
});
