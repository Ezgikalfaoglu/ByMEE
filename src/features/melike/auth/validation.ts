export type FormErrors = Record<string, string>;
export const emailIsValid = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
export function validateSignUp(name: string, email: string, password: string, confirm: string): FormErrors {
  const errors: FormErrors = {};
  if (!name.trim()) errors.name = 'Enter your name.';
  if (!emailIsValid(email)) errors.email = 'Enter a valid email address.';
  if (password.length < 8) errors.password = 'Use at least 8 characters.';
  if (confirm !== password) errors.confirm = 'Passwords do not match.';
  return errors;
}
export function validateCredentials(email: string, password: string): FormErrors {
  const errors: FormErrors = {};
  if (!emailIsValid(email)) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Enter your password.';
  return errors;
}
export function validateCode(code: string): FormErrors {
  return /^\d{6}$/.test(code) ? {} : { code: 'Enter the 6-digit code.' };
}
