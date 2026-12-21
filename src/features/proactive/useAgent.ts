import { useEffect, useSyncExternalStore } from 'react';
import { isDemo } from '@/edition';
import { readAgent, startVacationAgent, subscribeAgent, type AgentState } from './data/vacation';

/** Beemy's holiday work as it happens; starts it the first time a screen asks. */
export function useAgent(): AgentState {
  useEffect(() => {
    // The June holiday is part of the demo only.
    if (isDemo) startVacationAgent();
  }, []);
  return useSyncExternalStore(subscribeAgent, readAgent, readAgent);
}

/** "now", "2 min ago" for a step time. */
export function ago(iso: string, tr: boolean, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 45) return tr ? 'şimdi' : 'now';
  const m = Math.round(s / 60);
  if (m < 60) return tr ? `${m} dk önce` : `${m} min ago`;
  const h = Math.round(m / 60);
  return tr ? `${h} sa önce` : `${h} h ago`;
}
