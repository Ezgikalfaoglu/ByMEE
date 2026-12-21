import { startSocialSignIn } from './socialSignIn';
import { getPendingVerificationEmail } from './auth-flow-state';
import { emailIsValid } from './validation';

export type AuthResult = { ok: true } | { ok: false; reason: 'unavailable' | 'rejected' | 'redirecting' | 'not_set_up' };
export type SocialAuthProvider = 'google' | 'apple';
export type AuthService = {
  signUp(input: { name: string; email: string; password: string }): Promise<AuthResult>;
  verifyCode(input: { email: string; code: string }): Promise<AuthResult>;
  resendCode(input: { email: string }): Promise<AuthResult>;
  logIn(input: { email: string; password: string }): Promise<AuthResult>;
  requestPasswordReset(input: { email: string }): Promise<AuthResult>;
  signInWithProvider(provider: SocialAuthProvider): Promise<AuthResult>;
};

/** Local synthetic fixtures only. No email, OAuth or real account is created. */
export const SIMULATED_VERIFICATION_CODE = '123456';
type DemoAccount = { password: string; verified: boolean };

export function createSimulatedAuthService(): AuthService {
  // Credentials live only in this JavaScript session and are never written to device storage.
  const accounts = new Map<string, DemoAccount>([
    ['demo@bymee.test', { password: 'DemoPass123!', verified: true }],
  ]);
  const key = (email: string) => email.trim().toLowerCase();
  const rejected = { ok: false, reason: 'rejected' } as const;
  const unavailable = { ok: false, reason: 'unavailable' } as const;
  return {
    async signUp({ name, email, password }) {
      const address = key(email);
      if (!name.trim() || !emailIsValid(address) || password.length < 8 || accounts.get(address)?.verified) return rejected;
      accounts.set(address, { password, verified: false });
      return { ok: true };
    },
    async verifyCode({ email, code }) {
      const address = key(email);
      if (code !== SIMULATED_VERIFICATION_CODE) return rejected;
      const account = accounts.get(address);
      if (account) {
        if (account.verified) return rejected;
        account.verified = true;
        return { ok: true };
      }
      // Accounts live in memory, so an app reload on 04 Verify loses the sign-up. The pending
      // email is saved on the device: only that address may still finish its verification.
      if (!address || key(getPendingVerificationEmail()) !== address) return rejected;
      accounts.set(address, { password: '', verified: true });
      return { ok: true };
    },
    async resendCode({ email }) {
      const account = accounts.get(key(email));
      return account && !account.verified ? { ok: true } : rejected;
    },
    async logIn({ email, password }) {
      const account = accounts.get(key(email));
      return account?.verified && account.password === password ? { ok: true } : rejected;
    },
    async requestPasswordReset({ email }) {
      // The response is identical for known and unknown addresses.
      return emailIsValid(email.trim()) ? { ok: true } : rejected;
    },
    async signInWithProvider() { return unavailable; },
  };
}

export const simulatedAuthService = createSimulatedAuthService();

/** Kept for BM-089 until a real backend is configured. */
export const unconfiguredAuthService: AuthService = {
  async signUp() { return { ok: false, reason: 'unavailable' }; },
  async verifyCode() { return { ok: false, reason: 'unavailable' }; },
  async resendCode() { return { ok: false, reason: 'unavailable' }; },
  async logIn() { return { ok: false, reason: 'unavailable' }; },
  async requestPasswordReset() { return { ok: false, reason: 'unavailable' }; },
  async signInWithProvider() { return { ok: false, reason: 'unavailable' }; },
};

/**
 * 22 Dec: e-mail and password stay the local demo accounts; Google and Apple are real, through the
 * Beemy server (socialSignIn.ts).
 */
simulatedAuthService.signInWithProvider = (provider) => startSocialSignIn(provider);

export const authService: AuthService = simulatedAuthService;
