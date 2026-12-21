import { readTask } from '@/features/assistant/data/task.mock';
import { readTasks, resetBrief, taskIdFor } from './brief';
import { giveJob } from './giveJob';

beforeEach(() => resetBrief());

it('a job handed over becomes its own task that its row can open (phone test 22 Dec)', () => {
  const id = giveJob("Kadıköy'de cuma akşamı 2 kişilik masa bul", 'tr');
  expect(id).toBeTruthy();
  expect(taskIdFor("Kadıköy'de cuma akşamı 2 kişilik masa bul")).toBe(id);
  expect(readTasks()).toContain("Kadıköy'de cuma akşamı 2 kişilik masa bul");
  const task = readTask(id!, 'tr');
  expect(task?.transcript).toContain('Kadıköy');
  expect(task?.title).not.toMatch(/Antalya/);
});

it('an empty job does nothing', () => {
  expect(giveJob('   ', 'en')).toBeNull();
  expect(readTasks()).toHaveLength(0);
});
