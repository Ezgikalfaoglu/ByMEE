import { emailIsValid, validateCode, validateCredentials, validateSignUp } from './validation';

describe('auth form validation', () => {
  it('validates email and signup requirements', () => {
    expect(emailIsValid('person@example.com')).toBe(true);
    expect(emailIsValid('bad-email')).toBe(false);
    expect(validateSignUp('', 'bad', 'short', 'different')).toEqual({ name: 'Enter your name.', email: 'Enter a valid email address.', password: 'Use at least 8 characters.', confirm: 'Passwords do not match.' });
  });
  it('validates login and six digit codes', () => {
    expect(validateCredentials('a@b.com', '')).toEqual({ password: 'Enter your password.' });
    expect(validateCode('123')).toHaveProperty('code');
    expect(validateCode('123456')).toEqual({});
  });
});
