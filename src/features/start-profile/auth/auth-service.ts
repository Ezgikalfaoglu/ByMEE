export type AuthResult = { ok: true } | { ok: false; reason: 'unavailable' | 'rejected' };
export type SocialAuthProvider = 'google' | 'apple';
export type AuthService = {
  signUp(input: { name: string; email: string; password: string }): Promise<AuthResult>;
  verifyCode(input: { email: string; code: string }): Promise<AuthResult>;
  logIn(input: { email: string; password: string }): Promise<AuthResult>;
  requestPasswordReset(input: { email: string }): Promise<AuthResult>;
  signInWithProvider(provider: SocialAuthProvider): Promise<AuthResult>;
};

/** Optional local demo adapter. Never select this as the app's default auth service. */
export const simulatedAuthService: AuthService = {
  async signUp() { return { ok: true }; },
  async verifyCode({ code }) { return /^\d{6}$/.test(code) ? { ok: true } : { ok: false, reason: 'rejected' }; },
  async logIn() { return { ok: true }; },
  async requestPasswordReset() { return { ok: true }; },
  async signInWithProvider() { return { ok: true }; },
};

/** Default until a real backend is configured: never claims an account action succeeded. */
export const unconfiguredAuthService: AuthService = {
  async signUp() { return { ok: false, reason: 'unavailable' }; },
  async verifyCode() { return { ok: false, reason: 'unavailable' }; },
  async logIn() { return { ok: false, reason: 'unavailable' }; },
  async requestPasswordReset() { return { ok: false, reason: 'unavailable' }; },
  async signInWithProvider() { return { ok: false, reason: 'unavailable' }; },
};

export const authService: AuthService = unconfiguredAuthService;
