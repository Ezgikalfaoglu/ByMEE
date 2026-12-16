/**
 * 48 · Teach by showing (BM-079, Eda) data: workflowService.startRecording() / stopRecording(name).
 *
 * The prototype cannot watch other apps, so a recording plays the sample session of Figma 48: the user
 * buys filter coffee on Trendyol. It signs in on the way (password field) and pays at the end (card
 * field); neither is captured. At 00:42 the screen shows exactly Figma 48: three done steps and
 * "Picking the cheapest with 4+ stars" now.
 */

import { bi } from '@/features/authority/lib/localize';
import { clone, run, type Result } from '@/services';
import { capturedSteps, type CapturedStep, type UserEvent } from '../lib/teach';
import { createWorkflowNow, type Workflow } from './workflows.mock';

export const DEMO_SESSION: UserEvent[] = [
  { at: 2, kind: 'open', app: 'Trendyol' },
  { at: 7, kind: 'type', field: 'password', label: bi('the password', 'şifre'), text: 'never-kept' },
  { at: 12, kind: 'search', query: 'filter coffee 1 kg' },
  { at: 22, kind: 'sort', by: bi('price', 'Fiyata') },
  { at: 34, kind: 'pick', what: bi('the cheapest with 4+ stars', '4+ yıldızlı en ucuz ürün') },
  { at: 55, kind: 'cart' },
  { at: 64, kind: 'type', field: 'card', label: bi('the card number', 'kart numarası'), text: 'never-kept' },
];

type Recording = { id: string; events: UserEvent[]; app: string };

let recordings = new Map<string, Recording>();
let count = 0;

export function resetTeachMock() {
  recordings = new Map();
  count = 0;
}

function recording(id: string) {
  const r = recordings.get(id);
  if (!r) throw new Error('This recording has ended.');
  return r;
}

/** workflowService.startRecording() */
export function startRecording(events: UserEvent[] = DEMO_SESSION): Promise<Result<{ id: string }>> {
  return run('tools', () => {
    const id = `rec-${++count}`;
    const open = events.find((e) => e.kind === 'open');
    recordings.set(id, { id, events: clone(events), app: open && open.kind === 'open' ? open.app : 'Beemy' });
    return { id };
  });
}

/** The steps seen so far; the screen asks every second. */
export function readSteps(id: string, seconds: number): Promise<Result<CapturedStep[]>> {
  return run('tools', () => capturedSteps(recording(id).events, seconds));
}

/** The steps so far without a service call (kept when the recording stops with an error). */
export function stepsNow(id: string, seconds: number): CapturedStep[] {
  const r = recordings.get(id);
  return r ? capturedSteps(r.events, seconds) : [];
}

/** workflowService.stopRecording(name): saves the steps as a workflow (→ 49). */
export function stopRecording(id: string, name: string, seconds: number): Promise<Result<Workflow>> {
  return run('tools', () => {
    const r = recording(id);
    const steps = capturedSteps(r.events, seconds);
    if (!name.trim()) throw new Error('Name this workflow.');
    if (steps.length === 0) throw new Error('No steps yet.');
    const workflow = createWorkflowNow({
      name: bi(name.trim(), name.trim()),
      source: 'taught',
      app: r.app,
      trigger: { kind: 'manual' },
      steps: steps.map((s) => s.done),
      pays: steps.some((s) => s.buys),
    });
    recordings.delete(id);
    return workflow;
  });
}

/** Discard: the steps are dropped, nothing is saved. */
export function discardRecording(id: string) {
  recordings.delete(id);
}
