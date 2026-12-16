import { authService, createSimulatedAuthService, SIMULATED_VERIFICATION_CODE, simulatedAuthService, unconfiguredAuthService } from './auth-service';

describe('synthetic account adapter', () => {
  it('requires registration and the correct code before login', async () => {
    const service = createSimulatedAuthService();
    const account = { name: 'Elif', email: 'elif@example.test', password: 'password123' };
    await expect(service.logIn(account)).resolves.toEqual({ ok: false, reason: 'rejected' });
    await expect(service.signUp(account)).resolves.toEqual({ ok: true });
    await expect(service.logIn(account)).resolves.toEqual({ ok: false, reason: 'rejected' });
    await expect(service.verifyCode({ email: account.email, code: '000000' })).resolves.toEqual({ ok: false, reason: 'rejected' });
    await expect(service.resendCode({ email: account.email })).resolves.toEqual({ ok: true });
    await expect(service.verifyCode({ email: account.email, code: SIMULATED_VERIFICATION_CODE })).resolves.toEqual({ ok: true });
    await expect(service.logIn({ ...account, password: 'wrong' })).resolves.toEqual({ ok: false, reason: 'rejected' });
    await expect(service.logIn(account)).resolves.toEqual({ ok: true });
    await expect(service.signUp(account)).resolves.toEqual({ ok: false, reason: 'rejected' });
  });

  it('rejects unknown verification and does not reveal account existence on reset', async () => {
    const service = createSimulatedAuthService();
    await expect(service.verifyCode({ email: 'unknown@example.test', code: SIMULATED_VERIFICATION_CODE })).resolves.toEqual({ ok: false, reason: 'rejected' });
    for (const email of ['demo@bymee.test', 'unknown@example.test']) {
      await expect(service.requestPasswordReset({ email })).resolves.toEqual({ ok: true });
    }
    await expect(service.signInWithProvider('google')).resolves.toEqual({ ok: false, reason: 'unavailable' });
    await expect(service.signInWithProvider('apple')).resolves.toEqual({ ok: false, reason: 'unavailable' });
  });

  it('supports a documented synthetic returning-user fixture', async () => {
    await expect(createSimulatedAuthService().logIn({ email: 'demo@bymee.test', password: 'DemoPass123!' })).resolves.toEqual({ ok: true });
  });
});

it('selects the synthetic adapter and retains the unconfigured adapter', async () => {
  expect(authService).toBe(simulatedAuthService);
  await expect(unconfiguredAuthService.signUp({ name: 'Elif', email: 'elif@example.test', password: 'password123' }))
    .resolves.toEqual({ ok: false, reason: 'unavailable' });
});

describe('verification after an app reload (phone test 17 Dec)', () => {
  it('the saved pending email still verifies with the simulation code; other unknown emails do not', async () => {
    const { createSimulatedAuthService, SIMULATED_VERIFICATION_CODE: CODE } = jest.requireActual('./auth-service');
    const state = jest.requireActual('./auth-flow-state');
    const fresh = createSimulatedAuthService(); // a reload: no accounts in memory
    state.setPendingVerificationEmail('eda@example.test');
    await expect(fresh.verifyCode({ email: 'someone@example.test', code: CODE })).resolves.toEqual({ ok: false, reason: 'rejected' });
    await expect(fresh.verifyCode({ email: 'eda@example.test', code: '000000' })).resolves.toEqual({ ok: false, reason: 'rejected' });
    await expect(fresh.verifyCode({ email: 'EDA@example.test', code: CODE })).resolves.toEqual({ ok: true });
    state.clearPendingVerificationEmail();
  });
});
