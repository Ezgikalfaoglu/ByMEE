/**
 * Global permissions for 50 Permissions and approval rules (BM-072, Eda).
 *
 * getGlobal() / saveGlobal() are the authorityService of the v6.3 ticket. They are kept on the phone
 * (src/storage/settings.ts, AsyncStorage in the app) and every change is written to the activity log
 * under the task id "permissions", so "Permission history" opens 45 Activity log for exactly these.
 *
 * connectPermissions() (called once in app/_layout.tsx) gives the executor these settings: it applies
 * them when an action is first proposed (src/execution/globalPermissions.ts). Research runs never read them.
 */

import { appendLog, connectGlobalPermissions } from '@/execution';
import { clone, run, type Result } from '@/services';
import { getStoredPermissions, setStoredPermissions } from '@/storage/settings';
import type { Lang } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { DEFAULT_PERMISSIONS, diff, fromStored, validate, type GlobalPermissions, type PermissionChange } from '../lib/permissions';

/** The log's task id for permission changes; 45 Activity log is opened with it. */
export const PERMISSIONS_LOG_ID = 'permissions';

let cache: GlobalPermissions | null = null;

/** The settings now in use (defaults until loaded). Synchronous, for the executor and other mocks. */
export function readGlobal(): GlobalPermissions {
  return clone(cache ?? DEFAULT_PERMISSIONS);
}

export function getGlobal(): Promise<Result<GlobalPermissions>> {
  return run('execution', async () => {
    if (!cache) cache = fromStored(await getStoredPermissions());
    return clone(cache);
  });
}

export class PermissionsError extends Error {
  constructor(readonly code: 'autoNotLower' | 'badAmount') {
    super(code);
    this.name = 'PermissionsError';
  }
}

const NAMES: Record<PermissionChange['what'], Record<Lang, string>> = {
  askOver: { en: 'Always ask over', tr: 'Üstünde hep sor' },
  autoUpTo: { en: 'Auto approve up to', tr: 'Otomatik onay sınırı' },
  payments: { en: 'Payments', tr: 'Ödemeler' },
  emails: { en: 'Send emails', tr: 'E-posta gönderme' },
  calendar: { en: 'Calendar', tr: 'Takvim' },
  share: { en: 'Share personal data', tr: 'Kişisel veri paylaşma' },
  delete: { en: 'Delete things', tr: 'Bir şeyleri silme' },
};
const MODE_NAMES: Record<string, Record<Lang, string>> = {
  ask: { en: 'Ask', tr: 'Sor' },
  auto: { en: 'Auto', tr: 'Otomatik' },
  never: { en: 'Never', tr: 'Asla' },
};

/** "Payments: Ask → Auto", "Auto approve up to: ₺200 → ₺500". */
export function changeText(c: PermissionChange, lang: Lang): string {
  const value = (v: string) => (c.what === 'askOver' || c.what === 'autoUpTo' ? formatMoney(Number(v)) : MODE_NAMES[v][lang]);
  return `${NAMES[c.what][lang]}: ${value(c.from)} → ${value(c.to)}`;
}

/**
 * Saves the settings. Invalid limits are refused (nothing changes). Every change gets a log line; the
 * new settings apply to actions proposed after this (actions already waiting keep their decision).
 */
export function saveGlobal(next: GlobalPermissions, lang: Lang): Promise<Result<GlobalPermissions>> {
  return run('execution', async () => {
    const error = validate(next);
    if (error) throw new PermissionsError(error);
    const before = cache ?? fromStored(await getStoredPermissions());
    const changes = diff(before, next);
    await setStoredPermissions(next);
    cache = clone(next);
    for (const c of changes) {
      appendLog({
        taskId: PERMISSIONS_LOG_ID,
        title: lang === 'tr' ? `İzin değişti · ${changeText(c, lang)}` : `Permission changed · ${changeText(c, lang)}`,
        actor: 'beemy',
        status: 'approved',
        approvedBy: 'you',
        channel: 'tap',
        result: `permissions · ${c.what}: ${c.from} → ${c.to}`,
      });
    }
    return clone(next);
  });
}

/** The app's start: the executor reads these settings from now on; the saved ones load in the background. */
export function connectPermissions() {
  connectGlobalPermissions(readGlobal);
  getGlobal().catch(() => {
    // Defaults stay in use; 50 shows the error and Try again when it opens.
  });
}

/** For tests. */
export function resetPermissionsMock() {
  cache = null;
}
