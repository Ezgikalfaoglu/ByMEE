import { clone, run, type Result } from '@/services';
import type { MyTask } from '../types';

/**
 * Sample tasks for 20 · My tasks (BM-028). Synthetic data only.
 * Same cards as the Figma frame "20 · BM-028 · My tasks · Eda": 2 need you, 3 running, 12 done.
 * The real list comes from the task service later; screens only call listMyTasks().
 */

const minutesAgo = (now: Date, minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

function sampleTasks(now: Date): MyTask[] {
  const done: Array<[string, string]> = [
    ['Dentist appointment', 'Diş hekimi randevusu'],
    ['Reply to Dr. Aydın', "Dr. Aydın'a yanıt"],
    ['Movers for 19 December', '19 Aralık için nakliyeci'],
    ['Return the blue jacket', 'Mavi ceketi iade et'],
    ['Flat viewing in Bahçelievler', "Bahçelievler'de ev ziyareti"],
    ['Meeting with Ayşe moved', 'Ayşe ile toplantı taşındı'],
    ['Train to Eskişehir', 'Eskişehir treni'],
    ['Career centre meeting', 'Kariyer merkezi görüşmesi'],
    ['Gym membership renewal', 'Spor salonu üyeliği yenileme'],
    ['Library book renewal', 'Kütüphane kitabı uzatma'],
    ['Birthday gift for Can', "Can'a doğum günü hediyesi"],
    ['Haircut on Saturday', 'Cumartesi saç kesimi'],
  ];

  return [
    {
      id: 'task-antalya',
      group: 'needs_you',
      action: 'approve',
      title: { en: 'Antalya hotel', tr: 'Antalya oteli' },
      detail: { en: 'Lara Kervan · 3 nights', tr: 'Lara Kervan · 3 gece' },
      amount: 8450,
      // 36's Kervan Hotel booking (₺8.450, 3 nights): "book…" ids open the hotel booking, not the internship sample.
      actionId: 'book-antalya',
      updatedAt: minutesAgo(now, 2),
    },
    {
      id: 'task-internship',
      group: 'needs_you',
      action: 'answer',
      title: { en: 'Internship application', tr: 'Staj başvurusu' },
      detail: { en: 'Which CV should I send, English or Turkish?', tr: 'Hangi CV’yi göndereyim, İngilizce mi Türkçe mi?' },
      step: 2,
      totalSteps: 4,
      updatedAt: minutesAgo(now, 15),
    },
    {
      id: 'task-kadikoy',
      group: 'running',
      title: { en: 'Table in Kadıköy', tr: "Kadıköy'de masa" },
      detail: { en: 'Sat 20:00 · 4 people', tr: 'Cmt 20.00 · 4 kişi' },
      step: 3,
      totalSteps: 4,
      updatedAt: minutesAgo(now, 5),
    },
    {
      id: 'task-izmir-bus',
      group: 'running',
      title: { en: 'Bus to İzmir', tr: 'İzmir otobüsü' },
      detail: { en: 'Fri after 17:00 · under ₺700', tr: 'Cuma 17.00 sonrası · ₺700 altı' },
      step: 1,
      totalSteps: 3,
      updatedAt: minutesAgo(now, 40),
    },
    {
      id: 'task-flat',
      group: 'running',
      title: { en: '2+1 flat in Çankaya', tr: "Çankaya'da 2+1 ev" },
      detail: { en: 'Up to ₺22.000 · near the metro', tr: "₺22.000'ye kadar · metroya yakın" },
      step: 2,
      totalSteps: 5,
      updatedAt: minutesAgo(now, 90),
    },
    ...done.map<MyTask>(([en, tr], i) => ({
      id: `task-done-${i + 1}`,
      group: 'done',
      title: { en, tr },
      detail: { en: 'Done', tr: 'Tamamlandı' },
      updatedAt: minutesAgo(now, 60 * 24 * (i + 1)),
    })),
  ];
}

let tasks: MyTask[] | null = null;

/** All tasks of the user, newest first within each group. */
export function listMyTasks(): Promise<Result<MyTask[]>> {
  return run('tasks', () => {
    tasks ??= sampleTasks(new Date());
    return clone(tasks);
  });
}

/** Tests use this to set the list, e.g. an empty list for the empty state. */
export function setMyTasks(next: MyTask[] | null) {
  tasks = next ? clone(next) : null;
}
