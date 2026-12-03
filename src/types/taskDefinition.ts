import type { ActionType as ExecutorActionType } from '@/execution/types';
import type { Condition, Id, IsoDateTime, Lang, Money } from './common';

/**
 * BM-004 (Eda): the task definition.
 *
 * One structure for a task, so that the request parser (BM-027), the screens
 * (21 Task summary, 35 Authority setup, 22 Live plan) and the execution layer read the same fields.
 *
 * Rules
 * - A hard constraint must never be broken; a soft preference is only used to rank options.
 * - Payment, deposit, contract and data sharing are always separate actions.
 * - Authority is stored with the task, not in the profile. The profile never adds a new allowed action.
 * - Money is in TRY (Money from common.ts). Dates are ISO 8601 strings.
 */

/**
 * Read-only steps: they change nothing outside Beemy, so the executor does not need to check them.
 */
export const READ_ACTIONS = ['search', 'compare', 'draft_document', 'track'] as const;

/**
 * State-changing actions. Same names as the executor's ActionType (src/execution/types.ts, BM-029),
 * so an allowed action can be proposed as is. Payment, deposit, contract and data sharing are separate.
 */
export const BINDING_ACTIONS = [
  'book',
  'pay',
  'deposit',
  'contract',
  'send_email',
  'share_data',
  'calendar_add',
  'delete',
  'offer',
] as const satisfies readonly ExecutorActionType[];

/** Every executor action type must be listed above (compile-time check). */
type MissingBindingAction = Exclude<ExecutorActionType, (typeof BINDING_ACTIONS)[number]>;
const everyExecutorActionListed: MissingBindingAction extends never ? true : false = true;
void everyExecutorActionListed;

/** What Beemy may do: read steps plus executor actions. */
export const ACTION_TYPES = [...READ_ACTIONS, ...BINDING_ACTIONS] as const;
export type ReadAction = (typeof READ_ACTIONS)[number];
export type BindingAction = (typeof BINDING_ACTIONS)[number];
export type ActionType = ReadAction | BindingAction;

/** Actions that move money or sign for the user. They are never allowed by default (the profile cannot add them). */
export const MONEY_AND_CONTRACT_ACTIONS: readonly ActionType[] = ['pay', 'deposit', 'contract'];

export const isBindingAction = (action: ActionType): action is BindingAction =>
  (BINDING_ACTIONS as readonly string[]).includes(action);

/** "Valid for" on screen 35. Same values as AuthorityRule.validFor (Berfin, BM-013). */
export type ValidFor = 'task' | '7d' | 'always';

export const SHAREABLE_FIELDS = ['phone', 'email', 'cv', 'address', 'id_document'] as const;
export type ShareableField = (typeof SHAREABLE_FIELDS)[number];

/** A condition that must hold for every action, e.g. "≤ ₺600 per person" or "hybrid work". */
export type HardConstraint = {
  id: Id;
  /** Machine-readable field, e.g. "price_per_person", "work_model", "city". */
  field: string;
  operator: 'eq' | 'neq' | 'lte' | 'gte' | 'in' | 'not_in';
  value: string | number | boolean | Array<string | number>;
  /** Text shown on Task summary (21), in the request language. */
  label: string;
};

/** A wish used only to rank options. Lower rank = more important. */
export type SoftPreference = {
  id: Id;
  field: string;
  /** e.g. "window seat", "close to metro". */
  value: string | number | boolean;
  rank: number;
  label: string;
};

/** A person or organisation Beemy may contact or act for, e.g. "the hotel", "Ayşe". */
export type PartyInScope = {
  id: Id;
  name: string;
  kind: 'person' | 'organisation';
};

/** Which data may go to whom. Data not listed here is never shared. */
export type ShareableData = {
  field: ShareableField;
  /** Ids of parties in scope. */
  recipients: Id[];
};

export type TaskDefinition = {
  id: Id;
  /** Shown in headers, e.g. "Antalya trip". */
  title: string;
  /** What the user wants done, in the request language. */
  goal: string;
  hardConstraints: HardConstraint[];
  /** Ordered by rank (1 first). */
  softPreferences: SoftPreference[];
  allowedActions: ActionType[];
  partiesInScope: PartyInScope[];
  shareableData: ShareableData[];
  /** Document ids Beemy may use, e.g. "CV_en.pdf". */
  documents: string[];
  /** Highest amount of one action that Beemy may do on its own (screen 35 slider, ₺0–₺10.000). */
  amountCap: Money;
  validFor: ValidFor;
  /** End of validity; null for "Always". */
  validUntil: IsoDateTime | null;
  /** A = ask before every action, B = delegate the task. */
  condition: Condition;
  requestLanguage: Lang;
  documentLanguage: Lang;
  createdAt: IsoDateTime;
};

/** The fields the profile may fill in. It has no allowed actions on purpose. */
export type ProfileDefaults = {
  softPreferences?: SoftPreference[];
  documents?: string[];
  documentLanguage?: Lang;
};

export type ValidationError = { field: string; message: string };
export type ValidationResult = { ok: true; task: TaskDefinition } | { ok: false; errors: ValidationError[] };

export const AMOUNT_CAP_MAX: Money = 10000;

const REQUIRED_FIELDS = [
  'id',
  'title',
  'goal',
  'hardConstraints',
  'softPreferences',
  'allowedActions',
  'partiesInScope',
  'shareableData',
  'documents',
  'amountCap',
  'validFor',
  'validUntil',
  'condition',
  'requestLanguage',
  'documentLanguage',
  'createdAt',
] as const;

const isLang = (v: unknown): v is Lang => v === 'tr' || v === 'en';
const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** Checks a task definition before it is saved or run. Returns every problem, not only the first. */
export function validateTaskDefinition(input: unknown): ValidationResult {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, errors: [{ field: 'task', message: 'Task definition must be an object.' }] };
  }
  const task = input as Record<string, unknown>;
  const errors: ValidationError[] = [];
  const add = (field: string, message: string) => errors.push({ field, message });

  for (const field of REQUIRED_FIELDS) {
    if (!(field in task) || task[field] === undefined) add(field, 'Required field is missing.');
  }

  if ('id' in task && !isNonEmptyString(task.id)) add('id', 'Must be a non-empty string.');
  if ('title' in task && !isNonEmptyString(task.title)) add('title', 'Must be a non-empty string.');
  if ('goal' in task && !isNonEmptyString(task.goal)) add('goal', 'Must be a non-empty string.');

  if (Array.isArray(task.allowedActions)) {
    task.allowedActions.forEach((action, i) => {
      if (!ACTION_TYPES.includes(action as ActionType)) add(`allowedActions[${i}]`, `Unknown action "${String(action)}".`);
    });
    if (new Set(task.allowedActions).size !== task.allowedActions.length) add('allowedActions', 'Actions must be unique.');
  } else if ('allowedActions' in task) add('allowedActions', 'Must be a list.');

  for (const field of ['hardConstraints', 'softPreferences', 'partiesInScope', 'shareableData', 'documents']) {
    if (field in task && !Array.isArray(task[field])) add(field, 'Must be a list.');
  }

  if (Array.isArray(task.softPreferences)) {
    const ranks = (task.softPreferences as SoftPreference[]).map((p) => p.rank);
    const sorted = [...ranks].sort((a, b) => a - b);
    if (ranks.some((r, i) => r !== sorted[i])) add('softPreferences', 'Must be ordered by rank.');
  }

  if (Array.isArray(task.shareableData) && Array.isArray(task.partiesInScope)) {
    const partyIds = new Set((task.partiesInScope as PartyInScope[]).map((p) => p.id));
    (task.shareableData as ShareableData[]).forEach((item, i) => {
      if (!SHAREABLE_FIELDS.includes(item.field)) add(`shareableData[${i}].field`, `Unknown field "${String(item.field)}".`);
      if (!Array.isArray(item.recipients) || item.recipients.length === 0) {
        add(`shareableData[${i}].recipients`, 'Data can only be shared with named recipients.');
      } else {
        item.recipients
          .filter((id) => !partyIds.has(id))
          .forEach((id) => add(`shareableData[${i}].recipients`, `Recipient "${id}" is not in partiesInScope.`));
      }
    });
    const sharesData = (task.shareableData as ShareableData[]).length > 0;
    const allowsSharing = Array.isArray(task.allowedActions) && task.allowedActions.includes('share_data');
    if (sharesData && !allowsSharing) add('allowedActions', 'Shareable data is listed but "share_data" is not allowed.');
  }

  if ('amountCap' in task) {
    const cap = task.amountCap;
    if (typeof cap !== 'number' || Number.isNaN(cap) || cap < 0 || cap > AMOUNT_CAP_MAX) {
      add('amountCap', `Must be a number from 0 to ${AMOUNT_CAP_MAX}.`);
    }
  }

  if ('validFor' in task && !['task', '7d', 'always'].includes(task.validFor as string)) {
    add('validFor', 'Must be "task", "7d" or "always".');
  }
  if ('validUntil' in task) {
    if (task.validFor === 'always' && task.validUntil !== null) add('validUntil', 'Must be null when validFor is "always".');
    if (task.validFor !== 'always' && !isNonEmptyString(task.validUntil)) add('validUntil', 'Needs an end date unless validFor is "always".');
  }

  if ('condition' in task && task.condition !== 'A' && task.condition !== 'B') add('condition', 'Must be "A" or "B".');
  if ('requestLanguage' in task && !isLang(task.requestLanguage)) add('requestLanguage', 'Must be "tr" or "en".');
  if ('documentLanguage' in task && !isLang(task.documentLanguage)) add('documentLanguage', 'Must be "tr" or "en".');

  return errors.length === 0 ? { ok: true, task: task as unknown as TaskDefinition } : { ok: false, errors };
}

/**
 * Fills empty task fields from the profile. Rule: the profile never adds an allowed action,
 * never changes limits and never overrides what the user said in the request.
 */
export function applyProfileDefaults(task: TaskDefinition, profile: ProfileDefaults): TaskDefinition {
  return {
    ...task,
    softPreferences: task.softPreferences.length > 0 ? task.softPreferences : (profile.softPreferences ?? []),
    documents: task.documents.length > 0 ? task.documents : (profile.documents ?? []),
    documentLanguage: task.documentLanguage ?? profile.documentLanguage,
    allowedActions: task.allowedActions,
  };
}

/** True when an action of this type and amount is inside the task's authority. Condition A still asks first. */
export function isWithinAuthority(task: TaskDefinition, action: ActionType, amount: Money = 0): boolean {
  if (!task.allowedActions.includes(action)) return false;
  return amount <= task.amountCap;
}
