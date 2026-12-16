describe('confirm() on web (web test, 17 Dec: Alert.alert does nothing there)', () => {
  afterEach(() => { jest.resetModules(); delete (globalThis as { confirm?: unknown }).confirm; });

  it('asks with the browser dialog and resolves with its answer', async () => {
    const alert = jest.fn();
    jest.doMock('react-native', () => ({ Platform: { OS: 'web' }, Alert: { alert } }));
    const ask = jest.fn(() => true);
    (globalThis as { confirm?: unknown }).confirm = ask;
    const { confirm } = jest.requireActual<typeof import('./confirm')>('./confirm');
    await expect(confirm({ title: 'Remember this?', confirmLabel: 'Remember', cancelLabel: 'Not now' })).resolves.toBe(true);
    expect(ask).toHaveBeenCalledWith(expect.stringContaining('Remember this?'));
    expect(alert).not.toHaveBeenCalled();
  });

  it('never hangs: without a browser dialog it resolves false', async () => {
    jest.doMock('react-native', () => ({ Platform: { OS: 'web' }, Alert: { alert: jest.fn() } }));
    const { confirm } = jest.requireActual<typeof import('./confirm')>('./confirm');
    await expect(confirm({ title: 'Discard?', confirmLabel: 'Discard', cancelLabel: 'Keep' })).resolves.toBe(false);
  });
});
