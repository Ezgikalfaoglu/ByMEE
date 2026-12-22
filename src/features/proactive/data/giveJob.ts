import { createTaskFromDraft } from '@/features/assistant/data/task.mock';
import { stopPlan } from '@/features/assistant/data/plan.mock';
import { draftTaskDefinition } from '@/features/assistant/lib/understoodFacts';
import { addTask, linkTask, markJobUndone } from './brief';

type Lang = 'tr' | 'en';
type Saved = { text: string; language: Lang; undone?: boolean };
type Storage = { getItem: (key: string) => Promise<string | null>; setItem: (key: string, value: string) => Promise<void> };

/** Audit 22 Dec (BM-114): the jobs you give are kept on the device, so a reload does not lose them. */
const KEY = 'beemy.jobs.v1';
let storage: Storage | null = null;
let saved: Saved[] = [];
const ids: string[] = [];

export function connectJobStorage(s: Storage | null) {
  storage = s;
}

const write = () => {
  if (storage) void storage.setItem(KEY, JSON.stringify(saved)).catch(() => undefined);
};

function create(text: string, language: Lang): string {
  const draft = draftTaskDefinition(text, language);
  // 22 Dec (Hakan Hoca: direct results): every job becomes a task that opens done, even when the
  // words gave no clear goal; then the job itself is the goal.
  const id = createTaskFromDraft(draft.goal ? draft : { ...draft, goal: text }).id;
  linkTask(text, id);
  addTask(text);
  return id;
}

/**
 * Hands a job to Beemy (typed on Home or Tasks, or said to the voice bar). The job becomes a real task
 * of its own, which opens already done (what Beemy did, Edit, Undo).
 */
export function giveJob(text: string, language: Lang): string | null {
  const t = text.trim();
  if (!t) return null;
  const id = create(t, language);
  saved = [...saved, { text: t, language }];
  ids.push(id);
  write();
  return id;
}

/** Undo on the done screen: the job stays undone after a reload too. */
export function rememberUndone(taskId: string) {
  const i = ids.indexOf(taskId);
  if (i < 0) return;
  saved = saved.map((s, n) => (n === i ? { ...s, undone: true } : s));
  write();
}

/** Called once when the app opens: gives the saved jobs again, in order, so their ids and rows come back. */
export async function restoreJobs(): Promise<number> {
  if (!storage || saved.length) return 0;
  let list: Saved[] = [];
  try {
    const raw = await storage.getItem(KEY);
    list = raw ? (JSON.parse(raw) as Saved[]) : [];
  } catch {
    return 0;
  }
  if (!Array.isArray(list) || saved.length) return 0;
  for (const s of list) {
    if (!s || typeof s.text !== 'string' || !s.text.trim()) continue;
    const id = create(s.text.trim(), s.language === 'tr' ? 'tr' : 'en');
    saved.push({ text: s.text.trim(), language: s.language === 'tr' ? 'tr' : 'en', undone: !!s.undone });
    ids.push(id);
    if (s.undone) {
      stopPlan(id);
      markJobUndone(id);
    }
  }
  return saved.length;
}

/** Tests start clean. */
export function resetJobStorage() {
  storage = null;
  saved = [];
  ids.length = 0;
}
