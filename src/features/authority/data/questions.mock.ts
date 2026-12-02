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
import type { Id } from '@/types/common';
import type { ApprovalChannel } from '@/execution/types';
import type { Question, QuestionAnswer } from '../types';
import { appendAuthorityLog } from './authority.mock';

/** Reminder push after this long without an answer (story §3). */
export const REMINDER_AFTER_HOURS = 2;

export const sampleQuestion: Question = {
  id: 'q-demo',
  taskId: 'demo',
  text: 'Window or aisle?',
  reason: 'For your İzmir bus on Friday. You picked window the last 7 times.',
  options: [
    { id: 'window', label: 'Window', voiceAliases: ['window', 'cam', 'cam kenarı', 'pencere'] },
    { id: 'aisle', label: 'Aisle', voiceAliases: ['aisle', 'koridor'] },
    { id: 'any', label: "Doesn't matter", voiceAliases: ["doesn't matter", 'does not matter', 'any', 'fark etmez', 'farketmez'] },
  ],
  usual: 'window',
  status: 'open',
  reminderDueAt: hoursAfter(nowIso(), REMINDER_AFTER_HOURS),
};

const questions = new Map<Id, Question>();
const answers: QuestionAnswer[] = [];

function openFor(taskId: Id): Question {
  for (const q of questions.values()) if (q.taskId === taskId) return q;
  const fresh = { ...clone(sampleQuestion), id: `q-${taskId}`, taskId, reminderDueAt: hoursAfter(nowIso(), REMINDER_AFTER_HOURS) };
  questions.set(fresh.id, fresh);
  return fresh;
}

/** taskService.getQuestion(taskId): the open question of the task. */
export function getQuestion(taskId: Id): Promise<Result<Question>> {
  return run('tasks', () => clone(openFor(taskId)));
}

/** taskService.answer(questionId, value): saves, logs and lets the task resume. */
export function answerQuestion(
  questionId: Id,
  optionId: Id,
  channel: ApprovalChannel = 'tap',
  transcript?: string,
  remember = false,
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
      label: option.label,
      channel,
      transcript: channel === 'voice' ? transcript ?? '' : undefined,
      remember,
      at: nowIso(),
    };
    answers.push(answer);
    appendAuthorityLog(
      question.taskId,
      `Question answered: ${option.label} · by ${channel === 'voice' ? 'voice' : 'tap'}${remember ? ' · remembered' : ''}`,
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

export function readQuestion(taskId: Id): Question | null {
  for (const q of questions.values()) if (q.taskId === taskId) return clone(q);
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
