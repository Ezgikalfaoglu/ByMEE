import { resetMockConfig, setMockDelay } from '@/services';
import { resetExecutor } from '@/execution/executor';
import { resetPlanMock } from './plan.mock';
import { applyVoiceCorrection, correctionSample, getTask, resetTaskMock } from './task.mock';

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetPlanMock();
  resetTaskMock();
  resetExecutor();
});

describe('Change by voice on the summary stays on the same task (17 Dec)', () => {
  it('a new time goes into the Kadıköy task itself', async () => {
    const { data } = await applyVoiceCorrection('task-kadikoy', { when: 'Sun 20:00', who: null, budget: null, transcript: 'Make it Sunday evening instead' });
    expect(data.id).toBe('task-kadikoy');
    expect(data.when).toBe('Sun 20:00');
    expect(data.edited).toContain('when');
    expect((await getTask('task-kadikoy')).data.when).toBe('Sun 20:00');
  });

  it('a wish with no date or budget becomes a must-have of the internship, not a new task', async () => {
    const { data } = await applyVoiceCorrection('task-internship', { when: null, who: null, budget: null, transcript: 'Also mention my React project in the cover letter' });
    expect(data.id).toBe('task-internship');
    expect(data.title).toBe('Internship application');
    expect(data.mustHave).toContain('Also mention my React project in the cover letter');
  });

  it("each task's simulated voice talks about that task, never the Kadıköy table", () => {
    for (const id of ['task-internship', 'task-flat', 'task-izmir-bus', 'demo']) {
      expect(correctionSample(id, 'en')).not.toMatch(/Kadıköy|table/i);
      expect(correctionSample(id, 'tr')).not.toMatch(/Kadıköy|masa/i);
    }
  });
});
