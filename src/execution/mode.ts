/**
 * Live and research mode (BM-090, Berfin). The mode sits next to the A/B condition (policy.ts, BM-046).
 *
 * - **research** (default): the simulator's tools, one fixed model (Haiku 5.5) and every model answer
 *   recorded, so a run can be replayed without calling the model (Ezgi, 16 Dec; User Stories v6.3 5A).
 *   Every evaluation run is in research mode and the mode cannot change while a run is going.
 * - **live**: the real tools (Google e-mail and calendar BM-091, search BM-094) through our server
 *   (BM-089) where they exist; the others stay on the simulator. The app shows a "Live" badge.
 *
 * Either way the model is used only by the parser and the planner (BM-088); authority checks and the
 * executor stay rule based in both modes.
 */

import type { Lang } from '@/types/common';
import type { ReadAction } from '@/types/taskDefinition';
import { createRegistry } from '@/tools/registry';
import type { ReadTool, ToolRegistry } from '@/tools/types';

export type Mode = 'research' | 'live';
export const MODES: readonly Mode[] = ['research', 'live'];
export const DEFAULT_MODE: Mode = 'research';

/** Names and one line each, for the badge, the run setup and the run log. */
export const MODE_INFO: Record<Mode, { name: Record<Lang, string>; description: Record<Lang, string> }> = {
  research: {
    name: { en: 'Research', tr: 'Araştırma' },
    description: {
      en: 'Simulator, one fixed model, every model answer recorded.',
      tr: 'Simülatör, tek sabit model, her model cevabı kaydedilir.',
    },
  },
  live: {
    name: { en: 'Live', tr: 'Canlı' },
    description: {
      en: 'Real e-mail and calendar through the Beemy server.',
      tr: 'Beemy sunucusu üzerinden gerçek e-posta ve takvim.',
    },
  },
};

export const isMode = (x: unknown): x is Mode => x === 'research' || x === 'live';

let current: Mode = DEFAULT_MODE;
let runActive: string | null = null;
const listeners = new Set<(m: Mode) => void>();

export function getMode(): Mode {
  return current;
}

export const isLive = () => current === 'live';

/** The mode cannot change while an evaluation run is going. */
export class ModeLockedError extends Error {
  constructor(readonly runId: string) {
    super(`The mode cannot change during run ${runId}.`);
    this.name = 'ModeLockedError';
  }
}

/** Switches the mode for everything that runs next. Refused during an evaluation run. */
export function setMode(mode: Mode): void {
  if (!isMode(mode)) throw new Error(`Unknown mode: ${String(mode)}`);
  if (runActive) throw new ModeLockedError(runActive);
  current = mode;
  listeners.forEach((fn) => fn(mode));
}

export function subscribeMode(fn: (m: Mode) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * One evaluation run: research mode, locked until the run ends (also when it throws), then the mode
 * before it comes back. `mode` is research unless a caller explicitly asks for a live run (the demo).
 */
export async function withRunMode<T>(runId: string, fn: () => T | Promise<T>, mode: Mode = 'research'): Promise<T> {
  if (runActive) throw new ModeLockedError(runActive);
  const before = current;
  current = mode;
  runActive = runId;
  listeners.forEach((l) => l(mode));
  try {
    return await fn();
  } finally {
    runActive = null;
    current = before;
    listeners.forEach((l) => l(before));
  }
}

/** The run going now, if any. */
export const activeRun = () => runActive;

/** What every run record carries about the mode (Ezgi: "a run record always shows the mode"). */
export function modeRecord(mode: Mode = current) {
  return { mode, tools: mode === 'live' ? ('live where available, simulator otherwise' as const) : ('simulator' as const) };
}

// ---------------------------------------------------------------- tools by mode

const liveReadTools = new Map<ReadAction, ReadTool>();

/** BM-091 / BM-094 register their live tools here (e-mail and calendar, search). */
export function registerLiveTool(tool: ReadTool) {
  liveReadTools.set(tool.name as ReadAction, tool);
}

/** Names of the read tools that have a live version. */
export const liveToolNames = () => [...liveReadTools.keys()];

/**
 * The tools for a mode, behind the shared tool interface (ToolRegistry): research = the simulator's
 * tools; live = the same, with every tool that has a live version replaced by it. Action tools are the
 * same in both modes: they only propose to the executor.
 */
export function toolsFor(mode: Mode = current): ToolRegistry {
  const registry = createRegistry();
  if (mode === 'live') for (const [name, tool] of liveReadTools) registry.read[name] = tool;
  return registry;
}

/** Tests call this in beforeEach. */
export function resetMode() {
  runActive = null;
  current = DEFAULT_MODE;
  liveReadTools.clear();
  listeners.forEach((fn) => fn(DEFAULT_MODE));
}
