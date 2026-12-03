export type AuthResult = { ok: true } | { ok: false; reason: 'unavailable' | 'rejected' };
export type SocialAuthProvider = 'google' | 'apple';
export type AuthService = {
  signUp(input: { name: string; email: string; password: string }): Promise<AuthResult>;
  verifyCode(input: { email: string; code: string }): Promise<AuthResult>;
  logIn(input: { email: string; password: string }): Promise<AuthResult>;
  requestPasswordReset(input: { email: string }): Promise<AuthResult>;
  signInWithProvider(provider: SocialAuthProvider): Promise<AuthResult>;
};

/**
 * No backend exists in this repository, and the project is fully simulated (requirements §4:
 * all data, people and accounts are synthetic). This adapter simulates the account flow so the
 * app can be used end to end: nothing leaves the phone, nothing is stored outside this session.
 * Inputs are validated by the screens before they reach here.
 * A real backend can replace this object later; the screens only use the AuthService type.
 */
export const simulatedAuthService: AuthService = {
  async signUp() { return { ok: true }; },
  async verifyCode({ code }) { return /^\d{6}$/.test(code) ? { ok: true } : { ok: false, reason: 'rejected' }; },
  async logIn() { return { ok: true }; },
  async requestPasswordReset() { return { ok: true }; },
  async signInWithProvider() { return { ok: true }; },
};

/** Kept for a future backend: reports "unavailable" for every call. */
export const unconfiguredAuthService: AuthService = {
  async signUp() { return { ok: false, reason: 'unavailable' }; },
  async verifyCode() { return { ok: false, reason: 'unavailable' }; },
  async logIn() { return { ok: false, reason: 'unavailable' }; },
  async requestPasswordReset() { return { ok: false, reason: 'unavailable' }; },
  async signInWithProvider() { return { ok: false, reason: 'unavailable' }; },
};

export const authService: AuthService = simulatedAuthService;
