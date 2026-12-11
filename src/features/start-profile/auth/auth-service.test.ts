import { authService, simulatedAuthService, unconfiguredAuthService } from './auth-service';

describe('simulated auth adapter', () => {
  it('is available as an explicit local demo adapter, not the active default', async () => {
    await expect(simulatedAuthService.signUp({ name: 'Elif', email: 'elif@example.com', password: 'password123' })).resolves.toEqual({ ok: true });
    await expect(simulatedAuthService.logIn({ email: 'elif@example.com', password: 'password123' })).resolves.toEqual({ ok: true });
    await expect(simulatedAuthService.requestPasswordReset({ email: 'elif@example.com' })).resolves.toEqual({ ok: true });
  });

  it('accepts only a 6-digit verification code', async () => {
    await expect(simulatedAuthService.verifyCode({ email: 'elif@example.com', code: '123456' })).resolves.toEqual({ ok: true });
    await expect(simulatedAuthService.verifyCode({ email: 'elif@example.com', code: '12a' })).resolves.toEqual({ ok: false, reason: 'rejected' });
  });
});

describe('selected auth adapter', () => {
  it('does not report success while the backend is unconfigured', async () => {
    await expect(authService.signUp({ name: 'Elif', email: 'elif@example.com', password: 'password123' })).resolves.toEqual({ ok: false, reason: 'unavailable' });
    await expect(authService.logIn({ email: 'elif@example.com', password: 'password123' })).resolves.toEqual({ ok: false, reason: 'unavailable' });
    await expect(authService.requestPasswordReset({ email: 'elif@example.com' })).resolves.toEqual({ ok: false, reason: 'unavailable' });
    await expect(authService.verifyCode({ email: 'elif@example.com', code: '123456' })).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});

describe('unconfigured auth adapter', () => {
  it('reports unavailable without claiming sign-up succeeded', async () => {
    await expect(unconfiguredAuthService.signUp({ name: 'Elif', email: 'elif@example.com', password: 'password123' }))
      .resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});
