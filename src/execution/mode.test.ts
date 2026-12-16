import type { ReadTool } from '@/tools/types';
import {
  DEFAULT_MODE,
  ModeLockedError,
  activeRun,
  getMode,
  isLive,
  liveToolNames,
  modeRecord,
  registerLiveTool,
  resetMode,
  setMode,
  subscribeMode,
  toolsFor,
  withRunMode,
} from './mode';

/** BM-090: research and live mode, locked during a run, tools by mode, the mode in every run record. */

beforeEach(() => resetMode());

describe('the switch', () => {
  it('starts in research mode', () => {
    expect(DEFAULT_MODE).toBe('research');
    expect(getMode()).toBe('research');
    expect(isLive()).toBe(false);
  });

  it('switches to live and back, and tells the listeners', () => {
    const seen: string[] = [];
    const stop = subscribeMode((m) => seen.push(m));
    setMode('live');
    expect(isLive()).toBe(true);
    setMode('research');
    stop();
    setMode('live');
    expect(seen).toEqual(['live', 'research']);
  });

  it('refuses an unknown mode', () => {
    expect(() => setMode('demo' as never)).toThrow('Unknown mode');
  });
});

describe('a run', () => {
  it('runs in research mode even when the app is live, then the app mode comes back', async () => {
    setMode('live');
    const inside = await withRunMode('run-1', () => ({ mode: getMode(), run: activeRun() }));
    expect(inside).toEqual({ mode: 'research', run: 'run-1' });
    expect(getMode()).toBe('live');
    expect(activeRun()).toBeNull();
  });

  it('the mode cannot change while the run is going', async () => {
    await withRunMode('run-2', () => {
      expect(() => setMode('live')).toThrow(ModeLockedError);
      expect(getMode()).toBe('research');
    });
  });

  it('a second run cannot start inside the first', async () => {
    await withRunMode('run-3', async () => {
      await expect(withRunMode('run-4', () => 1)).rejects.toThrow('run run-3');
    });
  });

  it('the lock is released when the run fails', async () => {
    await expect(withRunMode('run-5', () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(activeRun()).toBeNull();
    setMode('live');
    expect(getMode()).toBe('live');
  });

  it('every run record says the mode and the tools', () => {
    expect(modeRecord('research')).toEqual({ mode: 'research', tools: 'simulator' });
    setMode('live');
    expect(modeRecord()).toEqual({ mode: 'live', tools: 'live where available, simulator otherwise' });
  });
});

describe('tools by mode', () => {
  const liveSearch: ReadTool = { kind: 'read', name: 'search', agent: 'research' as ReadTool['agent'], run: async () => ({ ok: true, data: 'live' }) as never };

  it('research uses the simulator tools; live swaps in only the tools that have a live version', () => {
    const sim = toolsFor('research');
    registerLiveTool(liveSearch);
    expect(liveToolNames()).toEqual(['search']);
    expect(toolsFor('research').read.search).toBe(sim.read.search);
    const live = toolsFor('live');
    expect(live.read.search).toBe(liveSearch);
    expect(live.read.compare).toBe(sim.read.compare);
    expect(Object.keys(live.action)).toEqual(Object.keys(sim.action));
  });
});
