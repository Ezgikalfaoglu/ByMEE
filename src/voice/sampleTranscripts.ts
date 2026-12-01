import type { SpeechLanguage } from './types';

/**
 * Sample transcripts for the dev switch “Use sample transcript” (BM-015).
 * Expo Go has no native speech-to-text, so QA replays these to test the
 * parser and the chips on 18 Voice assistant. The first one is the example
 * transcript on the Figma frame.
 */
export type SampleTranscript = {
  id: string;
  language: SpeechLanguage | 'mixed';
  text: string;
};

export const sampleTranscripts: readonly SampleTranscript[] = [
  {
    id: 'table-en',
    language: 'en',
    text: 'Find a table for four in Kadıköy on Saturday evening, under ₺600 per person',
  },
  {
    id: 'hotel-en',
    language: 'en',
    text: 'Book me a hotel in Antalya for 3 nights, 15 to 18 December, budget 8,450 lira',
  },
  {
    id: 'hotel-tr',
    language: 'tr',
    text: "Antalya'ya 3 gece otel bul, 15 ile 18 Aralık arası, bütçe 8.450 lira",
  },
  {
    id: 'mixed',
    language: 'mixed',
    text: "Book a table for four Kadıköy'de cumartesi akşamı, kişi başı 600 lira altında",
  },
];

export const DEFAULT_SAMPLE_ID = sampleTranscripts[0].id;

export function getSampleTranscript(id: string): SampleTranscript {
  return sampleTranscripts.find((s) => s.id === id) ?? sampleTranscripts[0];
}
