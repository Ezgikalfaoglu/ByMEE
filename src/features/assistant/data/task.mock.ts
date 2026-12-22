/**
 * Mock taskService for the task flow screens (BM-020, Berfin).
 *
 * Same names as the doc's service table: get(id), updateDefinition(id, patch),
 * start(id). Goes through `run('tasks', …)` like every mock (BM-003). The
 * sample task is the one on the Figma frame "21 · BM-020 · Task summary".
 * BM-004 (Eda) owns the real task service; the screens keep these names.
 */

import { clone, run, type Result } from '@/services';
import type { Id, Lang } from '@/types/common';
import { appendAuthorityLog, registerAuthorityTask } from '../../authority/data/authority.mock';
import { bi, localize, textIn, type Raw } from '../../authority/lib/localize';
import { DONE_TASKS } from '../../task-tools/data/doneTasks';
import { registerTaskPlan } from './plan.mock';
import type { TaskDraft } from '../lib/understoodFacts';
import { REQUIRED_FIELDS, type TaskDefinition, type TaskField, type TaskPatch } from '../types';

/** Elif's Antalya weekend, as on the Figma frame, in both languages. Same id as the authority sample task. */
export const sampleTaskRaw: Raw<TaskDefinition> = {
  id: 'demo',
  title: bi('Antalya trip', 'Antalya gezisi'),
  goal: bi('Weekend in Antalya', "Antalya'da hafta sonu"),
  when: bi('Jun 12–15 · 3 nights', '12–15 Haz · 3 gece'),
  who: bi('2 adults', '2 yetişkin'),
  budget: bi('Up to ₺12.000 total', 'Toplam en fazla ₺12.000'),
  mustHave: [bi('Sea view', 'Deniz manzarası'), bi('free cancellation', 'ücretsiz iptal')],
  avoid: [bi('Flights before 08:00', "08:00'den önceki uçuşlar")],
  edited: [],
  status: 'draft',
  language: 'en',
  transcript: bi(
    'Weekend in Antalya, June 12 to 15, 2 adults, up to 12.000 lira, sea view and free cancellation, no flights before 8',
    "Antalya'da hafta sonu, 12-15 Haziran, 2 yetişkin, en fazla 12.000 lira, deniz manzaralı ve ücretsiz iptal, 8'den önce uçuş olmasın",
  ),
};

/** The sample in English (older code and tests use this name). */
export const sampleTaskDefinition: TaskDefinition = localize<TaskDefinition>(sampleTaskRaw, 'en');

const definition = (id: Id, title: Raw<string>, fields: Partial<Raw<TaskDefinition>>): Raw<TaskDefinition> => ({
  id,
  title,
  goal: null,
  when: null,
  who: null,
  budget: null,
  mustHave: [],
  avoid: [],
  edited: [],
  status: 'running',
  language: 'en',
  transcript: title,
  ...fields,
});

/**
 * What 21 shows for the cards on 20 · My tasks ("Change the plan" on 22), so each task
 * shows its own summary, not the Antalya weekend (phone test, 17 Dec). Synthetic data only.
 */
export const taskDefinitionsRaw: Record<Id, Raw<TaskDefinition>> = {
  'task-antalya': { ...sampleTaskRaw, id: 'task-antalya', status: 'running' },
  'task-internship': definition('task-internship', bi('Internship application', 'Staj başvurusu'), {
    goal: bi('Apply to the Acme Software internship', 'Acme Software stajına başvur'),
    when: bi('Before the posting closes on Friday', 'İlan Cuma kapanmadan önce'),
    budget: bi('No cost', 'Ücretsiz'),
    mustHave: [bi('The CV you chose', 'Seçtiğin CV'), bi('a short cover letter', 'kısa bir ön yazı')],
    avoid: [bi('Sending without your check', 'Senin kontrolün olmadan göndermek')],
  }),
  'task-kadikoy': definition('task-kadikoy', bi('Table in Kadıköy', "Kadıköy'de masa"), {
    goal: bi('Dinner table in Kadıköy', "Kadıköy'de akşam yemeği için masa"),
    when: bi('Saturday 20:00', 'Cumartesi 20.00'),
    who: bi('4 people', '4 kişi'),
    budget: bi('Up to ₺3.000 total', 'Toplam en fazla ₺3.000'),
    mustHave: [bi('Indoor table', 'İç mekânda masa')],
  }),
  'task-izmir-bus': definition('task-izmir-bus', bi('Bus to İzmir', 'İzmir otobüsü'), {
    goal: bi('Bus ticket to İzmir', 'İzmir otobüs bileti'),
    when: bi('Friday after 17:00', 'Cuma 17.00 sonrası'),
    who: bi('1 adult', '1 yetişkin'),
    budget: bi('Under ₺700', '₺700 altı'),
    mustHave: [bi('Window seat', 'Cam kenarı koltuk')],
  }),
  'task-flat': definition('task-flat', bi('2+1 flat in Çankaya', "Çankaya'da 2+1 ev"), {
    goal: bi('Rent a 2+1 flat in Çankaya', "Çankaya'da 2+1 ev kirala"),
    when: bi('Move in by February', "Şubat'a kadar taşın"),
    budget: bi('Up to ₺22.000 a month', 'Aylık en fazla ₺22.000'),
    mustHave: [bi('Near the metro', 'Metroya yakın')],
  }),
};
for (const task of DONE_TASKS) {
  taskDefinitionsRaw[task.id] = definition(task.id, task.title, { goal: task.title, when: task.ending, budget: bi('No cost', 'Ücretsiz') });
}

// 35 Authority setup shows each task's own title (the Antalya sample shares with the hotel).
for (const [id, task] of Object.entries(taskDefinitionsRaw)) {
  registerAuthorityTask(id, task.title, id === 'task-antalya' ? ['hotel'] : ['task']);
}

const tasks = new Map<Id, Raw<TaskDefinition>>();
/** Tasks made on 18 or in the chat; their plan follows the rows edited on 21. */
const createdIds = new Set<Id>();
let created = 0;

function stored(id: Id): Raw<TaskDefinition> {
  const task = tasks.get(id);
  if (task) return task;
  // A card on 20 gets its own summary; other ids answer with the sample so every screen can be opened on its own.
  const own = Object.prototype.hasOwnProperty.call(taskDefinitionsRaw, id) ? taskDefinitionsRaw[id] : sampleTaskRaw;
  const fresh = { ...clone(own), id };
  tasks.set(id, fresh);
  return fresh;
}

/** taskService.get(id) */
export function getTask(id: Id, lang: Lang = 'en'): Promise<Result<TaskDefinition>> {
  return run('tasks', () => localize<TaskDefinition>(stored(id), lang));
}

/** taskService.updateDefinition(id, patch): a row edited on 21; the field shows "Edited". */
export function updateDefinition(id: Id, patch: TaskPatch, lang: Lang = 'en'): Promise<Result<TaskDefinition>> {
  return run('tasks', () => {
    const task = stored(id);
    const edited = new Set(task.edited);
    for (const key of Object.keys(patch) as TaskField[]) edited.add(key);
    Object.assign(task, patch, { edited: [...edited] });
    return localize<TaskDefinition>(task, lang);
  });
}

/**
 * A spoken correction on an open task (mic on 21 or 22): changes the rows it names
 * (when, who, budget) and keeps everything else; words that name no row become a
 * "Must have". The task stays the same task (demo feedback, 17 Dec: the mic opened
 * a new Kadıköy task instead).
 */
export function applyVoiceCorrection(id: Id, draft: Pick<TaskDraft, 'when' | 'who' | 'budget' | 'transcript'>, lang: Lang = 'en'): Promise<Result<TaskDefinition>> {
  return run('tasks', () => {
    const task = stored(id);
    const patch: TaskPatch = {};
    if (draft.when) patch.when = draft.when;
    if (draft.who) patch.who = draft.who;
    if (draft.budget) patch.budget = draft.budget;
    const text = draft.transcript.trim();
    if (!Object.keys(patch).length && text) patch.mustHave = [...(task.mustHave as string[]), text];
    const edited = new Set(task.edited);
    for (const key of Object.keys(patch) as TaskField[]) edited.add(key);
    Object.assign(task, patch, { edited: [...edited] });
    if (createdIds.has(id)) registerTaskPlan(localize<TaskDefinition>(task, 'en'));
    return localize<TaskDefinition>(task, lang);
  });
}

/** The sentence the simulated mic says when you correct this task (sample mode, no real speech-to-text). */
export function correctionSample(id: Id, lang: Lang): string {
  const samples: Record<string, [string, string]> = {
    'task-internship': ['Also mention my React project in the cover letter', 'Ön yazıda React projemden de bahset'],
    'task-kadikoy': ['Make it Sunday evening instead', 'Pazar akşamı olsun'],
    'task-flat': ['Keep the budget under 21,000 lira', 'Bütçe 21.000 lira olsun'],
    'task-izmir-bus': ['Make it Saturday evening instead', 'Cumartesi akşamı olsun'],
  };
  const [en, tr] = samples[id] ?? ['Keep the budget under 9,000 lira', 'Bütçe 9.000 lira olsun'];
  return lang === 'tr' ? tr : en;
}

/** taskService.start(id): "Looks good, start". Logged for 45 Activity log. */
export function startTask(id: Id, lang: Lang = 'en'): Promise<Result<TaskDefinition>> {
  return run('tasks', () => {
    const task = stored(id);
    task.status = 'running';
    if (createdIds.has(id)) {
      const t = localize<TaskDefinition>(task, 'en');
      registerTaskPlan({ id, title: t.title, when: t.when, who: t.who, budget: t.budget, goal: t.goal });
    }
    appendAuthorityLog(id, `Task started: ${textIn(task.title, 'en')}`);
    return localize<TaskDefinition>(task, lang);
  });
}

/** A short title from the goal: up to the first ", " or ". " (not the dot in "20.00"), at most 40 characters, cut at a word. */
export function titleFrom(goal: string | null): string {
  if (!goal) return 'New task';
  const first = goal.split(/[,.;](?:\s|$)/)[0].trim();
  if (first.length <= 40) return first;
  const cut = first.slice(0, 40);
  const space = cut.lastIndexOf(' ');
  return `${(space > 20 ? cut.slice(0, space) : cut.slice(0, 39)).trimEnd()}…`;
}

/** taskService.createFromText: 18 Done → a draft task for 21. Synchronous, no delay. */
export function createTaskFromDraft(draft: TaskDraft): TaskDefinition {
  created += 1;
  const task: TaskDefinition = {
    id: `task-${created}`,
    title: titleFrom(draft.goal),
    goal: draft.goal,
    when: draft.when,
    who: draft.who,
    budget: draft.budget,
    mustHave: [],
    avoid: [],
    edited: [],
    status: 'draft',
    language: draft.language,
    transcript: draft.transcript,
  };
  tasks.set(task.id, clone(task));
  createdIds.add(task.id);
  // Its own header on 35 and its own plan on 22, never the Antalya sample.
  registerAuthorityTask(task.id, task.title);
  registerTaskPlan({ id: task.id, title: task.title, when: task.when, who: task.who, budget: task.budget, goal: task.goal });
  return task;
}

/** Required fields that are still empty, in row order. */
export function missingFields(task: TaskDefinition): TaskField[] {
  return REQUIRED_FIELDS.filter((field) => !task[field]);
}

/** Synchronous read for tests and the execution layer. */
export function readTask(id: Id, lang: Lang = 'en'): TaskDefinition | null {
  const task = tasks.get(id);
  return task ? localize<TaskDefinition>(task, lang) : null;
}

/** Tests call this in beforeEach. */
export function resetTaskMock() {
  tasks.clear();
  createdIds.clear();
  created = 0;
}
