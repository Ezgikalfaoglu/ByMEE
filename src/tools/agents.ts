import type { AgentName } from '@/execution/types';
import type { BindingAction, ReadAction } from '@/types/taskDefinition';

/** Which agent card (23 Agents) a step belongs to. */
export const AGENT_FOR: Record<ReadAction | BindingAction, AgentName> = {
  search: 'prices',
  compare: 'prices',
  track: 'prices',
  draft_document: 'messages',
  send_email: 'messages',
  share_data: 'messages',
  book: 'booking',
  contract: 'booking',
  offer: 'prices',
  pay: 'payments',
  deposit: 'payments',
  calendar_add: 'calendar',
  delete: 'calendar',
};

