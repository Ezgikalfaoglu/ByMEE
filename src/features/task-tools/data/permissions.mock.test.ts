import { readLog, resetLog } from '@/execution';
import { setMockDelay } from '@/services';
import { createMemoryBackend, getStoredPermissions, setStorageBackend } from '@/storage/settings';
import { DEFAULT_PERMISSIONS } from '../lib/permissions';
import { changeText, getGlobal, PERMISSIONS_LOG_ID, readGlobal, resetPermissionsMock, saveGlobal } from './permissions.mock';

beforeEach(() => {
  setMockDelay(0);
  setStorageBackend(createMemoryBackend());
  resetPermissionsMock();
  resetLog();
});

describe('50 · Permissions and approval rules: data (BM-072)', () => {
  it('starts with the defaults', async () => {
    expect((await getGlobal()).data).toEqual(DEFAULT_PERMISSIONS);
    expect(readGlobal()).toEqual(DEFAULT_PERMISSIONS);
  });

  it('saves on the phone and survives a restart', async () => {
    const next = { ...DEFAULT_PERMISSIONS, byType: { ...DEFAULT_PERMISSIONS.byType, payments: 'auto' as const } };
    await saveGlobal(next, 'en');
    expect(await getStoredPermissions()).toEqual(next);
    resetPermissionsMock(); // like a restart: the cache is gone, the phone still has it
    expect((await getGlobal()).data.byType.payments).toBe('auto');
  });

  it('every change is logged under "permissions" for 45 Activity log', async () => {
    await saveGlobal({ ...DEFAULT_PERMISSIONS, autoUpTo: 300, byType: { ...DEFAULT_PERMISSIONS.byType, delete: 'ask' } }, 'en');
    const log = readLog();
    expect(log.map((e) => [e.taskId, e.title, e.status])).toEqual([
      [PERMISSIONS_LOG_ID, 'Permission changed · Auto approve up to: ₺200 → ₺300', 'approved'],
      [PERMISSIONS_LOG_ID, 'Permission changed · Delete things: Never → Ask', 'approved'],
    ]);
    expect(log[1].result).toBe('permissions · delete: never → ask');
  });

  it('invalid limits are refused and nothing changes or is logged', async () => {
    await expect(saveGlobal({ ...DEFAULT_PERMISSIONS, autoUpTo: 5000 }, 'en')).rejects.toMatchObject({ code: 'autoNotLower' });
    expect(readGlobal()).toEqual(DEFAULT_PERMISSIONS);
    expect(readLog()).toEqual([]);
    expect(await getStoredPermissions()).toBeNull();
  });

  it('change texts in Turkish', () => {
    expect(changeText({ what: 'payments', from: 'ask', to: 'never' }, 'tr')).toBe('Ödemeler: Sor → Asla');
    expect(changeText({ what: 'askOver', from: '5000', to: '4000' }, 'tr')).toBe('Üstünde hep sor: ₺5.000 → ₺4.000');
  });
});
