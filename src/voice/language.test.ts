import { detectLanguage, speechLocale } from './language';

describe('detectLanguage (BM-015)', () => {
  it('recognises English', () => {
    expect(
      detectLanguage('Find a table for four in Kadıköy on Saturday evening, under ₺600 per person'),
    ).toBe('en');
  });

  it('recognises Turkish', () => {
    expect(detectLanguage("Antalya'ya 3 gece otel bul, bütçe 8.450 lira")).toBe('tr');
  });

  it('resolves a mixed sentence to the dominant language', () => {
    expect(
      detectLanguage("Book a table for four Kadıköy'de cumartesi akşamı, kişi başı 600 lira altında"),
    ).toBe('tr');
    expect(detectLanguage('Book me a hotel in Antalya için 3 nights please')).toBe('en');
  });

  it('falls back to the app language when it cannot tell', () => {
    expect(detectLanguage('Antalya 3')).toBe('en');
    expect(detectLanguage('Antalya 3', 'tr')).toBe('tr');
  });

  it('maps languages to speech locales', () => {
    expect(speechLocale('en')).toBe('en-US');
    expect(speechLocale('tr')).toBe('tr-TR');
  });
});
