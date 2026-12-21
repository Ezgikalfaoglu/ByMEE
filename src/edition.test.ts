/** The working app (main) has no sample world; the demo (ezgi) keeps it. 22 Dec, Ezgi: "Ayır". */
describe('Beemy editions', () => {
  const load = (edition: 'demo' | 'live') => {
    const before = process.env.EXPO_PUBLIC_BEEMY_EDITION;
    process.env.EXPO_PUBLIC_BEEMY_EDITION = edition;
    let out: Record<string, unknown> = {};
    jest.isolateModules(() => {
      out = {
        edition: require('./edition').EDITION,
        items: require('./features/proactive/data/brief').ITEMS,
        facts: require('./features/proactive/data/memory').readFacts(),
        cards: require('./features/proactive/data/account').readAccount().cards,
        profile: require('./features/start-profile/lib/greeting').SAMPLE_PROFILE,
      };
    });
    if (before === undefined) delete process.env.EXPO_PUBLIC_BEEMY_EDITION;
    else process.env.EXPO_PUBLIC_BEEMY_EDITION = before;
    return out;
  };

  it('live: no sample helpers, memories, cards or user', () => {
    const live = load('live');
    expect(live.edition).toBe('live');
    expect(live.items).toEqual([]);
    expect(live.facts).toEqual([]);
    expect(live.cards).toEqual([]);
    expect(live.profile).toEqual({ name: '', email: '' });
  });

  it('demo: the sample world stays', () => {
    const demo = load('demo');
    expect((demo.items as unknown[]).length).toBeGreaterThan(0);
    expect((demo.facts as unknown[]).length).toBeGreaterThan(0);
    expect((demo.cards as unknown[]).length).toBe(1);
    expect((demo.profile as { name: string }).name).toBe('Elif Yılmaz');
  });
});
