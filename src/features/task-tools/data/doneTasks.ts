import type { Id } from '@/types/common';
import { bi, type Bi } from '../../authority/lib/localize';

/**
 * The 12 finished tasks under "Done" on 20 · My tasks (BM-028), with how each one ended.
 * One list for My tasks, the live plan (22), the summary (21) and the result (44), so a
 * finished task opens its own ending, not the Antalya sample (phone test, 17 Dec).
 * Synthetic data only.
 */
export type DoneTask = { id: Id; title: Bi; ending: Bi; timeSavedMin: number };

const done = (n: number, title: Bi, ending: Bi, timeSavedMin: number): DoneTask => ({ id: `task-done-${n}`, title, ending, timeSavedMin });

export const DONE_TASKS: readonly DoneTask[] = [
  done(1, bi('Dentist appointment', 'Diş hekimi randevusu'), bi('Booked for Tuesday 10:30', 'Salı 10.30 için randevu alındı'), 25),
  done(2, bi('Reply to Dr. Aydın', "Dr. Aydın'a yanıt"), bi('You sent the reply', 'Yanıtı gönderdin'), 10),
  done(3, bi('Movers for 19 December', '19 Aralık için nakliyeci'), bi('Movers booked for 19 Dec, 09:00', 'Nakliyeci 19 Aralık 09.00 için ayarlandı'), 90),
  done(4, bi('Return the blue jacket', 'Mavi ceketi iade et'), bi('Return accepted, refund on its way', 'İade kabul edildi, para iadesi yolda'), 30),
  done(5, bi('Flat viewing in Bahçelievler', "Bahçelievler'de ev ziyareti"), bi('Viewing set for Thursday 18:00', 'Ziyaret Perşembe 18.00 için ayarlandı'), 40),
  done(6, bi('Meeting with Ayşe moved', 'Ayşe ile toplantı taşındı'), bi('Moved to Friday 14:00', 'Cuma 14.00’e taşındı'), 15),
  done(7, bi('Train to Eskişehir', 'Eskişehir treni'), bi('Ticket for Saturday 08:20', 'Cumartesi 08.20 bileti alındı'), 35),
  done(8, bi('Career centre meeting', 'Kariyer merkezi görüşmesi'), bi('Meeting set for Monday 11:00', 'Görüşme Pazartesi 11.00 için ayarlandı'), 20),
  done(9, bi('Gym membership renewal', 'Spor salonu üyeliği yenileme'), bi('Renewed for 3 months', '3 ay için yenilendi'), 15),
  done(10, bi('Library book renewal', 'Kütüphane kitabı uzatma'), bi('Due date moved by 2 weeks', 'Teslim tarihi 2 hafta uzatıldı'), 10),
  done(11, bi('Birthday gift for Can', "Can'a doğum günü hediyesi"), bi('Gift arrives on Wednesday', 'Hediye Çarşamba günü geliyor'), 45),
  done(12, bi('Haircut on Saturday', 'Cumartesi saç kesimi'), bi('Booked for Saturday 12:00', 'Cumartesi 12.00 için randevu alındı'), 10),
];

export function findDoneTask(taskId: Id): DoneTask | undefined {
  return DONE_TASKS.find((task) => task.id === taskId);
}
