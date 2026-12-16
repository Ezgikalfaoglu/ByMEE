/**
 * Mock question service for 39 Voice question (BM-022, Berfin).
 *
 * Same names as the doc's service table: getQuestion(taskId), answer(questionId,
 * value). Goes through `run('tasks', …)` like every mock (BM-003). The sample
 * question is the one on frame "39 · BM-022 · Voice question". The planner
 * that creates questions is out of scope; BM-004 (Eda) owns the real service.
 */

import { clone, nowIso, run, type Result } from '@/services';
import { hoursAfter } from '@/services/mock/base';
import type { Id, Lang } from '@/types/common';
import type { ApprovalChannel } from '@/execution/types';
import { bi, localize, textIn, type Raw } from '../lib/localize';
import type { Question, QuestionAnswer } from '../types';
import { appendAuthorityLog } from './authority.mock';

/** Reminder push after this long without an answer (story §3). */
export const REMINDER_AFTER_HOURS = 2;

export const sampleQuestionRaw: Raw<Question> = {
  id: 'q-demo',
  taskId: 'demo',
  text: bi('Window or aisle?', 'Cam kenarı mı koridor mu?'),
  reason: bi('For your İzmir bus on Friday. You picked window the last 7 times.', 'Cuma günkü İzmir otobüsün için. Son 7 seferde cam kenarını seçtin.'),
  options: [
    { id: 'window', label: bi('Window', 'Cam kenarı'), voiceAliases: ['window', 'cam', 'cam kenarı', 'pencere'] },
    { id: 'aisle', label: bi('Aisle', 'Koridor'), voiceAliases: ['aisle', 'koridor'] },
    { id: 'any', label: bi("Doesn't matter", 'Fark etmez'), voiceAliases: ["doesn't matter", 'does not matter', 'any', 'fark etmez', 'farketmez'] },
  ],
  usual: 'window',
  status: 'open',
  reminderDueAt: hoursAfter(nowIso(), REMINDER_AFTER_HOURS),
};

/**
 * Questions of the sample tasks on 20 · My tasks. "Answer" on the internship card must ask about
 * the CV, not the İzmir bus seat (phone test, 17 Dec). Any other task gets the seat sample.
 */
export const taskQuestionsRaw: Record<Id, Omit<Raw<Question>, 'id' | 'taskId' | 'reminderDueAt'>> = {
  'task-internship': {
    text: bi('Which CV should I send?', 'Hangi CV’yi göndereyim?'),
    reason: bi('Acme Software posted the internship in English. You sent the English CV to the last 3 companies.', 'Acme Software ilanı İngilizce yayınladı. Son 3 şirkete İngilizce CV’ni gönderdin.'),
    options: [
      { id: 'cv-en', label: bi('English CV', 'İngilizce CV'), voiceAliases: ['english', 'ingilizce', 'english cv', 'ingilizce cv'] },
      { id: 'cv-tr', label: bi('Turkish CV', 'Türkçe CV'), voiceAliases: ['turkish', 'türkçe', 'turkish cv', 'türkçe cv'] },
      { id: 'cv-both', label: bi('Both', 'İkisi de'), voiceAliases: ['both', 'ikisi', 'ikisi de', 'her ikisi'] },
    ],
    usual: 'cv-en',
    status: 'open',
  },
};

/** The sample in English (older code and tests use this name). */
export const sampleQuestion: Question = localize<Question>(sampleQuestionRaw, 'en');

const questions = new Map<Id, Raw<Question>>();
const answers: QuestionAnswer[] = [];

function openFor(taskId: Id): Raw<Question> {
  for (const q of questions.values()) if (q.taskId === taskId) return q;
  const base = taskQuestionsRaw[taskId] ?? sampleQuestionRaw;
  const id = `q-${taskId}`;
  const fresh = { ...clone(sampleQuestionRaw), ...clone(base), id, taskId, reminderDueAt: hoursAfter(nowIso(), REMINDER_AFTER_HOURS) } as Raw<Question>;
  questions.set(id, fresh);
  return fresh;
}

/** taskService.getQuestion(taskId): the open question of the task. */
export function getQuestion(taskId: Id, lang: Lang = 'en'): Promise<Result<Question>> {
  return run('tasks', () => localize<Question>(openFor(taskId), lang));
}

/** taskService.answer(questionId, value): saves, logs and lets the task resume. */
export function answerQuestion(
  questionId: Id,
  optionId: Id,
  channel: ApprovalChannel = 'tap',
  transcript?: string,
  remember = false,
  lang: Lang = 'en',
): Promise<Result<QuestionAnswer>> {
  return run('tasks', () => {
    const question = [...questions.values()].find((q) => q.id === questionId);
    if (!question) throw new Error(`Unknown question ${questionId}`);
    const option = question.options.find((o) => o.id === optionId);
    if (!option) throw new Error(`Unknown option ${optionId}`);
    question.status = 'answered';
    const answer: QuestionAnswer = {
      questionId,
      optionId,
      label: textIn(option.label, lang),
      channel,
      transcript: channel === 'voice' ? transcript ?? '' : undefined,
      remember,
      at: nowIso(),
    };
    answers.push(answer);
    appendAuthorityLog(
      textIn(question.taskId, 'en'),
      `Question answered: ${textIn(option.label, 'en')} · by ${channel === 'voice' ? 'voice' : 'tap'}${remember ? ' · remembered' : ''}`,
    );
    return clone(answer);
  });
}

/** Picks the option a spoken answer names, or null. */
export function matchSpokenOption(question: Question, transcript: string) {
  const text = transcript.toLowerCase();
  if (!text.trim()) return null;
  return (
    question.options.find((o) => [o.label, ...o.voiceAliases].some((alias) => text.includes(alias.toLowerCase()))) ?? null
  );
}

export function readQuestion(taskId: Id, lang: Lang = 'en'): Question | null {
  for (const q of questions.values()) if (q.taskId === taskId) return localize<Question>(q, lang);
  return null;
}

export function readAnswers(): QuestionAnswer[] {
  return clone(answers);
}

/** Tests call this in beforeEach. */
export function resetQuestionsMock() {
  questions.clear();
  answers.length = 0;
}
