import { draftTaskDefinition, understoodFacts } from './understoodFacts';

describe('understood facts for 18 Voice assistant (BM-016, over the BM-027 parser)', () => {
  it('finds the chips of the Figma transcript', () => {
    const facts = understoodFacts(
      'Find a table for four in Kadıköy on Saturday evening, under ₺600 per person',
      'en',
    );
    expect(facts.map((f) => f.label)).toEqual(['Sat 20:00', '4 people', 'Kadıköy', '≤ ₺600 / person']);
  });

  it('labels the chips in Turkish when the app language is Turkish', () => {
    const facts = understoodFacts("Kadıköy'de cumartesi akşamı dört kişi için masa bul, kişi başı 600 lira altında", 'tr');
    expect(facts.map((f) => f.label)).toEqual(['Cmt 20:00', '4 kişi', 'Kadıköy', '≤ ₺600 / kişi']);
  });

  it('handles a hotel request with a date range and a budget', () => {
    const draft = draftTaskDefinition(
      'Book me a hotel in Antalya for 3 nights, 15 to 18 December, budget 8,450 lira',
      'en',
    );
    expect(draft.place).toBe('Antalya');
    expect(draft.when).toBe('15–18 Dec · 3 nights');
    expect(draft.budget).toBe('≤ ₺8.450');
    expect(draft.goal).toContain('Book me a hotel');
  });

  it('merges duplicates: one chip per fact', () => {
    const facts = understoodFacts('Table for four for 4 people on Saturday Saturday evening', 'en');
    expect(facts.filter((f) => f.kind === 'who')).toHaveLength(1);
    expect(facts.filter((f) => f.kind === 'when')).toHaveLength(1);
  });

  it('has no goal and asks one question when there is too little to go on', () => {
    expect(draftTaskDefinition('', 'en').goal).toBeNull();
    const draft = draftTaskDefinition('Um hello', 'en');
    expect(draft.goal).toBeNull();
    expect(draft.question).toBe('What should I do for you?');
    expect(draftTaskDefinition('Find a cheap bus to İzmir on Friday evening', 'en').goal).toContain('bus to İzmir');
  });

  it('finds nothing in an unrelated sentence', () => {
    expect(understoodFacts('Hello there', 'en')).toEqual([]);
  });
});
