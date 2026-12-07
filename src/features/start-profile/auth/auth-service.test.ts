import { authService, unconfiguredAuthService } from './auth-service';

describe('simulated auth adapter', () => {
  it('lets the synthetic account flow continue without a backend', async () => {
    await expect(authService.signUp({ name: 'Elif', email: 'elif@example.com', password: 'password123' })).resolves.toEqual({ ok: true });
    await expect(authService.logIn({ email: 'elif@example.com', password: 'password123' })).resolves.toEqual({ ok: true });
    await expect(authService.requestPasswordReset({ email: 'elif@example.com' })).resolves.toEqual({ ok: true });
  });

  it('accepts only a 6-digit verification code', async () => {
    await expect(authService.verifyCode({ email: 'elif@example.com', code: '123456' })).resolves.toEqual({ ok: true });
    await expect(authService.verifyCode({ email: 'elif@example.com', code: '12a' })).resolves.toEqual({ ok: false, reason: 'rejected' });
  });
});

describe('unconfigured auth adapter', () => {
  it('reports unavailable without claiming sign-up succeeded', async () => {
    await expect(unconfiguredAuthService.signUp({ name: 'Elif', email: 'elif@example.com', password: 'password123' }))
      .resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});
