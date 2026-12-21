import { advancePlan, readPlan, registerTaskPlan } from './plan.mock';

it('a new table task plays through to the demo options with photos and a map (phone test 22 Dec)', () => {
  registerTaskPlan({ id: 'task-new-table', title: "Kadıköy'de cuma akşamı 2 kişilik masa bul", when: 'Cum 20:00', who: '2 kişi', budget: '₺1.500' });
  expect(readPlan('task-new-table', 'tr')?.found ?? []).toHaveLength(0);
  const plan = advancePlan('task-new-table');
  expect(plan.steps[1].status).toBe('done');
  expect(plan.found?.length).toBeGreaterThan(1);
  expect(plan.found?.[0].photos?.length).toBeGreaterThan(0);
  expect(plan.map).toBeTruthy();
  expect(plan.title).not.toMatch(/Antalya/);
});

it('a task with nothing alike still waits at looking for options', () => {
  registerTaskPlan({ id: 'task-new-other', title: 'Annemin doğum gününü hatırlat', when: null, who: null, budget: null });
  expect(readPlan('task-new-other', 'tr')?.found ?? []).toHaveLength(0);
});
