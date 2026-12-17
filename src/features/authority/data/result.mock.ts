/**
 * Mock taskService for 44 Task completed (BM-058, Berfin): getResult(taskId).
 *
 * Honest results: the result is verified only when the booking's executor
 * record exists (status done with a transaction id). Unverified → the screen
 * is not shown and 22 says "Checking the booking…". On the first verified
 * read the learned fact is saved (source "Task {name}") and "Task completed"
 * is logged, once.
 */

import { appendLog, readLog, readProposal } from '@/execution';
import { readPlan } from '@/features/assistant/data/plan.mock';
import { findDoneTask } from '@/features/task-tools/data/doneTasks';
import { clone, run, type Result } from '@/services';
import type { Id, Lang } from '@/types/common';
import { bi, localize, type Raw } from '../lib/localize';
import { readLearned, saveLearned } from './learned.mock';
import type { TaskResult } from '../types';

/** The booking the sample task ends with (frame "44 · BM-058"). */
export const RESULT_BOOKING_ACTION = 'book-demo';

export const LEARNED_TEXT = bi(
  "Being near the sea matters more to you than price. I'll use that next time.",
  'Denize yakın olmak senin için fiyattan daha önemli. Bir dahakine bunu kullanacağım.',
);

/** The receipt texts of frame "44 · BM-058" in both languages. */
export const RESULT_SAMPLE = {
  kind: bi('Booking', 'Rezervasyon'),
  dates: bi('Jun 12–15 · 3 nights · 2 adults', '12–15 Haz · 3 gece · 2 yetişkin'),
  flight: bi('Flight', 'Uçuş'),
};

/**
 * How each demo task on 20 · My tasks ends: its own approval, and what the
 * receipt shows once that approval has really run (17 Dec: they all ended on Antalya).
 */
type TaskEnding = { actionId: Id; kind: Raw<string>; name: Raw<string>; dates: Raw<string>; paid: number | null; items: Raw<{ label: string; value: string }>[]; timeSavedMin: number; learned: Raw<string> };
export const TASK_ENDINGS: Record<Id, TaskEnding> = {
  'task-internship': {
    actionId: 'send-intern',
    kind: bi('Application sent', 'Başvuru gönderildi'),
    name: 'Acme Software · HR',
    dates: bi('With your CV · before Friday', 'CV’nle birlikte · Cuma’dan önce'),
    paid: null,
    items: [{ label: bi('Cover letter', 'Ön yazı'), value: bi('A · project-led', 'A · proje odaklı') }],
    timeSavedMin: 90,
    learned: bi('You like cover letters that open with a real project. I will start with one next time.', 'Gerçek bir projeyle açılan ön yazıları seviyorsun. Bir dahakine böyle başlayacağım.'),
  },
  'task-kadikoy': {
    actionId: 'book-kadikoy',
    kind: bi('Table booked', 'Masa ayırtıldı'),
    name: 'Moda Teras Mutfak',
    dates: bi('Saturday 20:00 · 4 people', 'Cumartesi 20.00 · 4 kişi'),
    paid: null,
    items: [{ label: bi('Expected bill', 'Tahmini hesap'), value: bi('about ₺2.600, paid at the table', 'yaklaşık ₺2.600, masada ödenir') }],
    timeSavedMin: 25,
    learned: bi('For dinners with friends you prefer Moda. I will look there first.', 'Arkadaş yemeklerinde Moda’yı tercih ediyorsun. Önce oraya bakacağım.'),
  },
  'task-izmir-bus': {
    actionId: 'pay-izmir',
    kind: bi('Ticket bought', 'Bilet alındı'),
    name: 'Kamil Koç · İzmir',
    dates: bi('Friday 18:30 · seat 14, window', 'Cuma 18.30 · koltuk 14, cam kenarı'),
    paid: 620,
    items: [{ label: bi('Refund', 'İade'), value: bi('until 2 h before', '2 saat öncesine kadar') }],
    timeSavedMin: 20,
    learned: bi('You like a window seat on evening buses. I will ask for one next time.', 'Akşam otobüslerinde cam kenarı seviyorsun. Bir dahakine onu isteyeceğim.'),
  },
  'task-flat': {
    actionId: 'send-flat-viewings',
    kind: bi('Viewings arranged', 'Ziyaretler ayarlandı'),
    name: bi('2 flats in Çankaya', "Çankaya'da 2 ev"),
    dates: bi('Saturday 11:00 and 14:00', 'Cumartesi 11.00 ve 14.00'),
    paid: null,
    items: [
      { label: bi('11:00', '11.00'), value: bi('2+1 near Kızılay · ₺21.500', "Kızılay'a yakın 2+1 · ₺21.500") },
      { label: bi('14:00', '14.00'), value: bi('2+1 in Bahçelievler · ₺19.800', "Bahçelievler'de 2+1 · ₺19.800") },
    ],
    timeSavedMin: 120,
    learned: bi('Being close to the metro matters most to you in a flat.', 'Bir evde metroya yakın olmak senin için en önemlisi.'),
  },
};

const completed = new Set<Id>();

/** True when the booking's executor record exists (done, with a transaction id). No side effects. */
export function isResultVerified(bookingActionId: Id = RESULT_BOOKING_ACTION): boolean {
  const proposal = readProposal(bookingActionId);
  return proposal?.status === 'done' && !!proposal.approval?.transactionId;
}

/**
 * A task under "Done" on 20 already finished: its result is its own ending (no Antalya
 * booking, no payment). The Antalya trip and "demo" still wait for the booking record.
 */
export function isTaskResultVerified(taskId: Id, bookingActionId: Id = RESULT_BOOKING_ACTION): boolean {
  if (findDoneTask(taskId)) return true;
  const ending = TASK_ENDINGS[taskId];
  return isResultVerified(ending ? ending.actionId : bookingActionId);
}

/** The cover letter that was really sent (the one picked on the option screen). */
function chosenLetter(taskId: Id, lang: Lang): Raw<{ label: string; value: string }>[] | null {
  const letter = readPlan(taskId, lang)?.found?.find((f) => f.kind === 'letter' && f.best);
  return letter ? [{ label: lang === 'tr' ? 'Ön yazı' : 'Cover letter', value: letter.name }] : null;
}

function ownEndingResult(taskId: Id, lang: Lang): TaskResult | null {
  const ending = TASK_ENDINGS[taskId];
  if (!ending) return null;
  const proposal = readProposal(ending.actionId);
  const verified = proposal?.status === 'done' && !!proposal.approval?.transactionId;
  const title = bi(readPlan(taskId, 'en')?.title ?? taskId, readPlan(taskId, 'tr')?.title ?? taskId);
  const source = bi(`Task ${title.en}`, `Görev: ${title.tr}`);
  const receipt = readLog().find((e) => e.actionId === ending.actionId && (e.status === 'approved' || e.status === 'auto') && e.transactionId);
  const index = readLearned('en').findIndex((f) => f.source === source.en);
  let learned = index >= 0 ? readLearned(lang)[index] : null;
  if (verified && !completed.has(taskId)) {
    completed.add(taskId);
    if (!learned) learned = saveLearned(ending.learned, source, lang);
    appendLog({ taskId, title: `Task completed · ${title.en}`, actor: 'beemy', status: 'auto', dataShared: [], transactionId: proposal?.approval?.transactionId ?? undefined, result: 'completed · action record verified' });
  }
  const result: Raw<TaskResult> = {
    taskId,
    title,
    verified,
    ending: 'done',
    booking: { kind: ending.kind, name: ending.name, dates: ending.dates, status: 'confirmed' },
    paid: ending.paid,
    saved: null,
    items: chosenLetter(taskId, lang) ?? clone(ending.items),
    timeSavedMin: ending.timeSavedMin,
    learnedFact: verified ? clone(learned) : null,
    receiptLogEntryId: receipt?.id ?? null,
  };
  return localize<TaskResult>(result, lang);
}

function doneTaskResult(taskId: Id, lang: Lang): TaskResult | null {
  const task = findDoneTask(taskId);
  if (!task) return null;
  const result: Raw<TaskResult> = {
    taskId,
    title: task.title,
    verified: true,
    ending: 'done',
    booking: { kind: bi('Done', 'Tamamlandı'), name: task.title, dates: task.ending, status: 'confirmed' },
    paid: null,
    saved: null,
    items: [],
    timeSavedMin: task.timeSavedMin,
    learnedFact: null,
    receiptLogEntryId: null,
  };
  return localize<TaskResult>(result, lang);
}

export function resultOf(taskId: Id, bookingActionId: Id = RESULT_BOOKING_ACTION, lang: Lang = 'en'): TaskResult {
  const finished = doneTaskResult(taskId, lang) ?? ownEndingResult(taskId, lang);
  if (finished) return finished;
  const proposal = readProposal(bookingActionId);
  const verified = proposal?.status === 'done' && !!proposal.approval?.transactionId;
  const title = bi(readPlan(taskId, 'en')?.title ?? 'Antalya trip', readPlan(taskId, 'tr')?.title ?? 'Antalya gezisi');
  const source = bi(`Task ${title.en}`, `Görev: ${title.tr}`);
  const receipt = readLog().find((e) => e.actionId === bookingActionId && (e.status === 'approved' || e.status === 'auto') && e.transactionId);
  const index = readLearned('en').findIndex((f) => f.source === source.en);
  let learned = index >= 0 ? readLearned(lang)[index] : null;

  if (verified && !completed.has(taskId)) {
    completed.add(taskId);
    if (!learned) learned = saveLearned(LEARNED_TEXT, source, lang);
    appendLog({ taskId, title: `Task completed · ${title.en}`, actor: 'beemy', status: 'auto', dataShared: [], transactionId: proposal?.approval?.transactionId ?? undefined, result: 'completed · booking record verified' });
  }

  const result: Raw<TaskResult> = {
    taskId,
    title,
    verified,
    ending: 'booking',
    booking: { kind: RESULT_SAMPLE.kind, name: 'Lara Kervan Otel', dates: RESULT_SAMPLE.dates, status: 'confirmed' },
    paid: proposal?.action.amount ?? 8450,
    saved: 1150,
    items: [{ label: RESULT_SAMPLE.flight, value: 'TK 2412 · ₺2.340' }],
    timeSavedMin: 160,
    learnedFact: verified ? clone(learned) : null,
    receiptLogEntryId: receipt?.id ?? null,
  };
  return localize<TaskResult>(result, lang);
}

/** taskService.getResult(taskId) */
export function getResult(taskId: Id, bookingActionId: Id = RESULT_BOOKING_ACTION, lang: Lang = 'en'): Promise<Result<TaskResult>> {
  return run('tasks', () => resultOf(taskId, bookingActionId, lang));
}

/** Tests call this in beforeEach. */
export function resetResultMock() {
  completed.clear();
}
