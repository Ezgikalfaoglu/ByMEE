import { firstName, greeting } from './greeting';

describe('09 Home greeting', () => {
  it('follows the time of day in both languages', () => {
    expect(greeting(8, false)).toBe('Good morning');
    expect(greeting(14, true)).toBe('İyi günler');
    expect(greeting(23, false)).toBe('Good evening');
    expect(greeting(0, true)).toBe('İyi akşamlar');
  });
  it('uses the first name of the signed-up user, or the sample name', () => {
    expect(firstName('Ezgi Kalfaoğlu')).toBe('Ezgi');
    expect(firstName('   ')).toBe('Elif');
  });
});
