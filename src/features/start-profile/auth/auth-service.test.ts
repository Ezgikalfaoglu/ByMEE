import { authService } from './auth-service';

describe('unconfigured auth adapter', () => {
  it('reports unavailable without claiming sign-up succeeded', async () => {
    await expect(authService.signUp({ name: 'Elif', email: 'elif@example.com', password: 'password123' }))
      .resolves.toEqual({ ok: false, reason: 'unavailable' });
  });
});
