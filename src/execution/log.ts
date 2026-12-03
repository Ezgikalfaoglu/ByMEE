/**
 * The activity log (BM-029). One list for everything Beemy did, decided or
 * was asked: 45 Activity log and 46 Log entry details read it, the executor
 * and the task screens write it. In memory until a store exists.
 */

import { clone, nowIso } from '@/services';
import type { LogEntry } from './types';

const entries: LogEntry[] = [];

export type LogInput = Omit<LogEntry, 'id' | 'at' | 'dataShared'> & { dataShared?: string[]; at?: string };

export function appendLog(input: LogInput): LogEntry {
  const entry: LogEntry = {
    ...input,
    id: `log-${entries.length + 1}`,
    at: input.at ?? nowIso(),
    dataShared: input.dataShared ?? [],
  };
  entries.push(entry);
  return clone(entry);
}

export function readLog(): LogEntry[] {
  return clone(entries);
}

export function readLogEntry(id: string): LogEntry | null {
  const entry = entries.find((e) => e.id === id);
  return entry ? clone(entry) : null;
}

/** Tests call this in beforeEach. */
export function resetLog() {
  entries.length = 0;
}
