export type AuthResult = { ok: true } | { ok: false; reason: 'unavailable' | 'rejected' };
export type AuthService = {
  signUp(input: { name: string; email: string; password: string }): Promise<AuthResult>;
  verifyCode(input: { email: string; code: string }): Promise<AuthResult>;
  logIn(input: { email: string; password: string }): Promise<AuthResult>;
  requestPasswordReset(input: { email: string }): Promise<AuthResult>;
};

/** No backend exists in this repository. This adapter intentionally never reports success. */
export const authService: AuthService = {
  async signUp() { return { ok: false, reason: 'unavailable' }; },
  async verifyCode() { return { ok: false, reason: 'unavailable' }; },
  async logIn() { return { ok: false, reason: 'unavailable' }; },
  async requestPasswordReset() { return { ok: false, reason: 'unavailable' }; },
};
