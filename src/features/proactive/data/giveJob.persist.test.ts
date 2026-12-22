import { readPlan, resetPlanMock } from '@/features/assistant/data/plan.mock';
import { readTask, resetTaskMock } from '@/features/assistant/data/task.mock';
import { jobUndone, readTasks, resetBrief, taskIdFor } from './brief';
import { connectJobStorage, giveJob, rememberUndone, resetJobStorage, restoreJobs } from './giveJob';

const memory = () => {
  const box = new Map<string, string>();
  return { getItem: async (k: string) => box.get(k) ?? null, setItem: async (k: string, v: string) => void box.set(k, v) };
};

beforeEach(() => {
  resetTaskMock();
  resetPlanMock();
  resetBrief();
  resetJobStorage();
});

it('jobs you gave come back after a reload, with their rows and their own tasks (BM-114, audit 22 Dec)', async () => {
  const store = memory();
  connectJobStorage(store);
  const a = giveJob("Bana Ankara'da kiralık ev bul", 'tr')!;
  const b = giveJob('Cuma toplantısını hazırla', 'tr')!;
  rememberUndone(b);
  await Promise.resolve();

  // A reload: everything in memory is gone, the device storage stays.
  resetTaskMock();
  resetPlanMock();
  resetBrief();
  resetJobStorage();
  connectJobStorage(store);
  expect(await restoreJobs()).toBe(2);

  expect(readTasks()).toEqual(["Bana Ankara'da kiralık ev bul", 'Cuma toplantısını hazırla']);
  expect(taskIdFor("Bana Ankara'da kiralık ev bul")).toBe(a);
  expect(readTask(a)?.goal).toBeTruthy();
  expect(jobUndone(b)).toBe(true);
  expect(readPlan(b)?.status).toBe('stopped');
});

it('with no device storage nothing is kept and nothing breaks', async () => {
  giveJob('Spor salonuna yazıl', 'tr');
  expect(await restoreJobs()).toBe(0);
});
