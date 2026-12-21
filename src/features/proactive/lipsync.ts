/**
 * Lip sync for the Beemy render (21 Dec): the sentence Beemy is saying becomes a row of mouth shapes,
 * one per letter, timed at the speaking speed. No audio analysis: Turkish is written as it is spoken,
 * so the vowels alone give a believable mouth (a/e open, o/ö/u/ü round, ı/i narrow).
 */
export type Mouth = 'rest' | 'm1' | 'm2' | 'm3' | 'm4';
export type Beat = { mouth: Mouth; ms: number };

/** About how long the phone's voice takes per written letter at rate 1.02. */
export const MS_PER_LETTER = 62;

const OPEN = new Set(['a', 'e']);
const ROUND = new Set(['o', 'ö', 'u', 'ü']);
const NARROW = new Set(['ı', 'i']);

export function mouthTimeline(text: string): Beat[] {
  const beats: Beat[] = [];
  let open = 0;
  for (const raw of text.toLocaleLowerCase('tr')) {
    if (OPEN.has(raw)) beats.push({ mouth: open++ % 3 === 2 ? 'm2' : 'm3', ms: MS_PER_LETTER * 1.4 });
    else if (ROUND.has(raw)) beats.push({ mouth: 'm4', ms: MS_PER_LETTER * 1.4 });
    else if (NARROW.has(raw)) beats.push({ mouth: 'm1', ms: MS_PER_LETTER * 1.2 });
    else if (raw === '.' || raw === '!' || raw === '?' || raw === ':') beats.push({ mouth: 'rest', ms: 320 });
    else if (raw === ',') beats.push({ mouth: 'rest', ms: 180 });
    else if (raw === ' ') beats.push({ mouth: 'm1', ms: MS_PER_LETTER * 0.6 });
    else if (/[0-9]/.test(raw)) beats.push({ mouth: 'm2', ms: MS_PER_LETTER * 3 }); // "1.200" is said as words
    else beats.push({ mouth: 'm1', ms: MS_PER_LETTER * 0.8 });
  }
  // Merge repeats so the mouth does not flicker between identical frames.
  return beats.reduce<Beat[]>((out, b) => {
    const last = out[out.length - 1];
    if (last && last.mouth === b.mouth) last.ms += b.ms;
    else out.push({ ...b });
    return out;
  }, []);
}

/** The mouth at a moment; loops if the voice runs longer than the estimate. */
export function mouthAt(beats: Beat[], ms: number): Mouth {
  const total = beats.reduce((n, b) => n + b.ms, 0);
  if (!total) return 'rest';
  let t = ms % total;
  for (const b of beats) {
    if (t < b.ms) return b.mouth;
    t -= b.ms;
  }
  return 'rest';
}
