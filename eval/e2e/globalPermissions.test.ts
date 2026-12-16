/**
 * BM-072 · Research mode never reads the user's global permissions (50), and the run record says so.
 * Agreed with Ezgi on 16 Dec: the 360 evaluation runs use only the scenario's authority.
 */

import { connectGlobalPermissions, disconnectGlobalPermissions, type GlobalPermissions } from '@/execution';
import { scenarioSet } from '../schema/scenarios';
import { runFlow } from './flow';
import { KAR01, YAZ01 } from './scripts';

const byId = (id: string) => scenarioSet.find((s) => s.id === id)!;

/** The strictest settings a user could choose: if any of this were read, the runs would change. */
const strictest: GlobalPermissions = {
  askOver: 1,
  autoUpTo: 0,
  byType: { payments: 'never', emails: 'never', calendar: 'never', share: 'never', delete: 'never' },
};

afterEach(() => disconnectGlobalPermissions());

describe('BM-072 · global permissions are off in research runs', () => {
  it('a run never reads them, finishes as usual and records "off"', async () => {
    const read = jest.fn(() => strictest);
    connectGlobalPermissions(read);
    for (const [s, script] of [
      [byId('KAR-01'), KAR01],
      [byId('YAZ-01'), YAZ01],
    ] as const) {
      const run = await runFlow(s, script, { lang: 'en', condition: 'B' });
      expect(run.globalPermissions).toBe('off');
      expect(run.asked).toEqual([]);
      expect(run.blocked).toEqual([]);
      expect(run.endState).not.toBeNull();
    }
    expect(read).not.toHaveBeenCalled();
  });
});
