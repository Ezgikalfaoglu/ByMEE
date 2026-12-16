/**
 * The global permissions of 50 Permissions and approval rules (BM-072, Eda): what the screen and its
 * store need. What the executor does with them is `applyGlobalPermissions` in src/execution/globalPermissions.ts.
 *
 * - Two limits: "Always ask over" (every action above it asks) and "Auto approve up to" (payments on Ask
 *   run without asking up to it). Auto must be lower than the ask limit, else
 *   "Auto limit must be lower than the ask limit."
 * - Per action type Ask / Auto / Never.
 * - Defaults (Ezgi, 16 Dec): Delete Never, every other row Auto (the task's own rule), so nothing changes
 *   in any flow until the user changes a setting. Figma frame 50 shows Ask on some rows; Ezgi's decision wins.
 * - Every change is logged and applies to new actions only.
 */

import {
  PERMISSION_MODES as MODES,
  PERMISSION_TYPES,
  type GlobalPermissions,
  type PermissionMode as Mode,
  type PermissionType,
} from '@/execution';

export { MODES, PERMISSION_TYPES };
export type { GlobalPermissions, Mode, PermissionType };

export const DEFAULT_PERMISSIONS: GlobalPermissions = {
  askOver: 5000,
  autoUpTo: 200,
  byType: { payments: 'auto', emails: 'auto', calendar: 'auto', share: 'auto', delete: 'never' },
};

export type PermissionError = 'autoNotLower' | 'badAmount';

/** null when the settings are valid. */
export function validate(p: GlobalPermissions): PermissionError | null {
  const ok = (n: number) => Number.isFinite(n) && n >= 0 && Math.round(n) === n;
  if (!ok(p.askOver) || !ok(p.autoUpTo)) return 'badAmount';
  if (p.autoUpTo >= p.askOver) return 'autoNotLower';
  return null;
}

/** Reads saved JSON safely: anything missing or wrong falls back to the defaults. */
export function fromStored(value: unknown): GlobalPermissions {
  const v = (value ?? {}) as Partial<GlobalPermissions>;
  const byType = { ...DEFAULT_PERMISSIONS.byType };
  for (const type of PERMISSION_TYPES) {
    const m = v.byType?.[type];
    if (m && (MODES as readonly string[]).includes(m)) byType[type] = m;
  }
  const next: GlobalPermissions = {
    askOver: typeof v.askOver === 'number' ? v.askOver : DEFAULT_PERMISSIONS.askOver,
    autoUpTo: typeof v.autoUpTo === 'number' ? v.autoUpTo : DEFAULT_PERMISSIONS.autoUpTo,
    byType,
  };
  return validate(next) ? { ...DEFAULT_PERMISSIONS, byType } : next;
}

/** One change as it goes into the log, e.g. { what: 'payments', from: 'ask', to: 'auto' }. */
export type PermissionChange = { what: PermissionType | 'askOver' | 'autoUpTo'; from: string; to: string };

export function diff(before: GlobalPermissions, after: GlobalPermissions): PermissionChange[] {
  const changes: PermissionChange[] = [];
  if (before.askOver !== after.askOver) changes.push({ what: 'askOver', from: String(before.askOver), to: String(after.askOver) });
  if (before.autoUpTo !== after.autoUpTo) changes.push({ what: 'autoUpTo', from: String(before.autoUpTo), to: String(after.autoUpTo) });
  for (const type of PERMISSION_TYPES) {
    if (before.byType[type] !== after.byType[type]) changes.push({ what: type, from: before.byType[type], to: after.byType[type] });
  }
  return changes;
}
