import { DEFAULT_PERMISSIONS, diff, fromStored, validate, type GlobalPermissions } from './permissions';

const p = (patch: Partial<GlobalPermissions> = {}, byType: Partial<GlobalPermissions['byType']> = {}): GlobalPermissions => ({
  ...DEFAULT_PERMISSIONS,
  ...patch,
  byType: { ...DEFAULT_PERMISSIONS.byType, ...byType },
});

describe('50 · Permissions and approval rules: rules (BM-072)', () => {
  it("defaults (Ezgi, 16 Dec): ask over ₺5.000, auto up to ₺200, Delete Never, every other row Auto", () => {
    expect(DEFAULT_PERMISSIONS).toEqual({
      askOver: 5000,
      autoUpTo: 200,
      byType: { payments: 'auto', emails: 'auto', calendar: 'auto', share: 'auto', delete: 'never' },
    });
  });

  it('auto approve must be lower than the ask limit', () => {
    expect(validate(p())).toBeNull();
    expect(validate(p({ autoUpTo: 5000 }))).toBe('autoNotLower');
    expect(validate(p({ autoUpTo: 6000 }))).toBe('autoNotLower');
    expect(validate(p({ askOver: -1 }))).toBe('badAmount');
    expect(validate(p({ autoUpTo: 12.5 }))).toBe('badAmount');
  });

  it('saved data is read safely: wrong or missing values fall back to the defaults', () => {
    expect(fromStored(null)).toEqual(DEFAULT_PERMISSIONS);
    expect(fromStored({ askOver: 3000, autoUpTo: 500, byType: { payments: 'ask', delete: 'maybe' } })).toEqual(
      p({ askOver: 3000, autoUpTo: 500 }, { payments: 'ask' }),
    );
    // invalid limits keep the chosen modes but not the limits
    expect(fromStored({ askOver: 100, autoUpTo: 500, byType: { emails: 'ask' } })).toEqual(p({}, { emails: 'ask' }));
  });

  it('changes are listed one by one for the log', () => {
    expect(diff(p(), p({ autoUpTo: 300 }, { payments: 'ask', delete: 'ask' }))).toEqual([
      { what: 'autoUpTo', from: '200', to: '300' },
      { what: 'payments', from: 'auto', to: 'ask' },
      { what: 'delete', from: 'never', to: 'ask' },
    ]);
    expect(diff(p(), p())).toEqual([]);
  });
});
