jest.mock('expo-speech', () => ({ getAvailableVoicesAsync: jest.fn(async () => []) }), { virtual: true });

import { forSpeech, pickVoice, sentences } from './beemyVoice';

describe("Beemy's voice (22 Dec)", () => {
  it('picks the most natural voice for the language', () => {
    const voices = [
      { identifier: 'a', name: 'Yelda (Compact)', language: 'tr-TR' },
      { identifier: 'b', name: 'Google Türkçe', language: 'tr-TR' },
      { identifier: 'c', name: 'Microsoft Emel Online (Natural) - Turkish', language: 'tr-TR' },
      { identifier: 'd', name: 'Samantha', language: 'en-US' },
    ];
    expect(pickVoice(voices, 'tr')?.identifier).toBe('c');
    expect(pickVoice(voices.slice(0, 2), 'tr')?.identifier).toBe('b');
    expect(pickVoice(voices, 'en')?.identifier).toBe('d');
    expect(pickVoice([], 'tr')).toBeUndefined();
  });

  it('says the name and short units the way a person would', () => {
    expect(forSpeech('Beemy’n 25 dk kazandırdı, ₺15.000 bütçe 🎉', 'tr')).toBe('Bimin 25 dakika kazandırdı, 15.000 lira bütçe');
    expect(forSpeech('~2 sa', 'tr')).toBe('yaklaşık 2 saat');
  });

  it('splits into sentences and breaks very long ones at a comma', () => {
    expect(sentences('Günaydın Elif. Dört iş hallettim!')).toEqual(['Günaydın Elif.', 'Dört iş hallettim!']);
    const long = Array.from({ length: 8 }, (_, i) => `bu ${i}. parça biraz uzun bir parça`).join(', ') + '.';
    const parts = sentences(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 160)).toBe(true);
  });
});
